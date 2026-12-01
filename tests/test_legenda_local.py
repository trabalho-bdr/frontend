"""Execute the national Q5 SQL with deterministic, independent DuckDB fixtures."""

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import duckdb
from fastapi import HTTPException

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server'))
import legenda_local as q


class LocalLegendaTests(unittest.TestCase):
    def setUp(self):
        self.con = duckdb.connect(':memory:')
        self.addCleanup(self.con.close)
        self.con.execute("""
            CREATE TABLE Cargo(id_cargo INT,nome VARCHAR,sistema VARCHAR);
            CREATE TABLE Eleicao(id_eleicao VARCHAR,ano INT,turno INT,tipo_eleicao VARCHAR);
            CREATE TABLE Estado(uf VARCHAR,nome VARCHAR);
            CREATE TABLE Municipio(id_municipio VARCHAR,nome VARCHAR,uf VARCHAR);
            CREATE TABLE Partido(id_partido VARCHAR,sigla VARCHAR);
            CREATE TABLE Votos_Partido_Municipio(id_eleicao VARCHAR,id_cargo INT,
                id_municipio VARCHAR,id_partido VARCHAR,votos_nominais BIGINT,votos_legenda BIGINT);
            CREATE TABLE Candidatura(id_candidatura VARCHAR,id_candidato VARCHAR,
                id_eleicao VARCHAR,id_cargo INT,id_municipio VARCHAR,id_partido VARCHAR,uf VARCHAR,nome_urna VARCHAR);
            CREATE TABLE Resultado_Candidatura(id_candidatura VARCHAR,votos BIGINT,situacao VARCHAR,eleito BOOLEAN);
            CREATE TABLE Foto_Candidato(id_candidatura VARCHAR,ano_foto INT,sha256 VARCHAR,mime_type VARCHAR,imagem BLOB);
            INSERT INTO Cargo VALUES (1,'Presidente','MAJORITARIO'),(2,'Vice-Presidente','MAJORITARIO'),
                (6,'Deputado Federal','PROPORCIONAL'),(8,'Deputado Distrital','PROPORCIONAL'),(13,'Vereador','PROPORCIONAL');
            INSERT INTO Estado VALUES ('SP','São Paulo'),('CE','Ceará'),('DF','Distrito Federal'),('BR','Brasil'),('ZZ','Exterior');
            INSERT INTO Municipio VALUES ('3550308','São Paulo','SP'),('2304400','Fortaleza','CE'),
                ('5300108','Brasília','DF'),('0000000','Nacional','BR');
            INSERT INTO Partido VALUES ('13-PT','PT'),('22-PL','PL');
            INSERT INTO Eleicao VALUES ('f02',2002,1,'ORDINARIA'),('f22',2022,1,'ORDINARIA'),
                ('f26',2026,1,'ORDINARIA'),('d26',2026,1,'ORDINARIA'),
                ('v24',2024,1,'ORDINARIA'),('p22',2022,1,'ORDINARIA'),
                ('p22t2',2022,2,'ORDINARIA'),('s26',2026,1,'Eleição Extraordinária'),('t26',2026,2,'ORDINARIA');
            INSERT INTO Votos_Partido_Municipio VALUES
                ('f02',6,'3550308','13-PT',90,10),('f22',6,'3550308','13-PT',180,20),
                ('f26',6,'3550308','13-PT',270,30),('f26',6,'3550308','22-PL',100,0),
                ('f26',6,'2304400','13-PT',90,10),('f26',6,'0000000','13-PT',0,9999),
                ('s26',6,'3550308','13-PT',0,9999),('t26',6,'3550308','13-PT',0,9999),
                ('d26',8,'5300108','13-PT',85,15),('v24',13,'3550308','13-PT',97,3),
                ('p22',1,'3550308','13-PT',70,0),('p22',1,'3550308','22-PL',30,0);
            INSERT INTO Candidatura VALUES
                ('winner','person','f22',6,'3550308','13-PT','SP','Ana'),
                ('p1','president','p22',1,NULL,'13-PT','BR','Presidente'),
                ('p2','president','p22t2',1,NULL,'13-PT','BR','Presidente');
            INSERT INTO Resultado_Candidatura VALUES ('winner',100,'ELEITO POR QP',TRUE),
                ('p1',50,'2º TURNO',FALSE),('p2',60,'ELEITO',TRUE);
        """)
        runner = patch.object(q, 'rows', self.rows)
        runner.start()
        self.addCleanup(runner.stop)
        environment = patch.dict(os.environ, {'LOCAL_DUCKDB_PATH': 'fixture.duckdb'})
        environment.start()
        self.addCleanup(environment.stop)

    def rows(self, sql, params=None):
        result = self.con.execute(sql, params or {})
        names = [c[0] for c in result.description]
        return [dict(zip(names,row)) for row in result.fetchall()]

    def test_options_follow_all_offices_and_years_and_preserve_unavailable_offices(self):
        meta = q.options()
        self.assertEqual(meta['anos'], [2026,2024,2022,2002])
        self.assertEqual({r['uf'] for r in meta['estados']}, {'SP','CE','DF'})
        self.assertEqual(next(c for c in meta['cargos'] if c['id']==8)['anos'], [2026])
        self.assertEqual(next(c for c in meta['cargos'] if c['id']==2)['anos'], [])

    def test_filters_bind_native_party_ids_and_series_is_weighted(self):
        result = q.data(2026,6,'SP',partido='13-PT')
        self.assertEqual([r['ano'] for r in result['rows']], [2002,2022,2026])
        self.assertEqual((result['summary']['legenda'],result['summary']['total'],result['summary']['valor']), (30,300,10))
        all_states = q.data(2026,6)
        self.assertEqual(all_states['summary']['valor'], 8)
        self.assertEqual({r['id'] for r in all_states['territorios']}, {'SP','CE'})
        self.assertEqual([r['ano'] for r in result['historico_partidos']], [2002,2022,2026])

    def test_editorial_views_receive_the_same_complete_native_counts(self):
        panorama = q.panorama()['rows']
        self.assertNotIn('Presidente', {r['cargo'] for r in panorama})
        district = next(r for r in panorama if r['cargo']=='Deputado Distrital')
        self.assertEqual(district['valor'],15)
        history = q.state_history(2026,6,'13-PT')['rows']
        self.assertEqual({r['uf'] for r in history}, {'SP','CE'})
        sp = next(r for r in history if r['uf']=='SP' and r['ano']==2026)
        self.assertEqual((sp['legenda'],sp['nominais']), (30,270))

    def test_missing_is_not_zero_and_majority_is_explicitly_not_applicable(self):
        missing = q.data(2024,6,'SP')
        self.assertIsNone(missing['summary'])
        presidential = q.data(2022,1,'SP')
        self.assertFalse(presidential['legenda_aplicavel'])
        self.assertEqual(presidential['summary']['legenda'], 0)
        self.con.execute("INSERT INTO Votos_Partido_Municipio VALUES ('f26',6,'3550308','13-PT',100,NULL)")
        self.assertIsNone(q.data(2026,6,'SP')['summary']['valor'])

    def test_district_and_municipality_facets_use_real_coverage(self):
        self.assertEqual(q.data(2026,8,'DF')['summary']['valor'],15)
        self.assertEqual(q.facets(2024,13,'SP')['municipios'], [{'id':'3550308','nome':'São Paulo'}])
        for kwargs in [{'uf':'BR'}, {'uf':'SP','municipio':'2304400'}, {'partido':"13-PT' OR 1=1--"}]:
            with self.assertRaises(HTTPException):
                q.data(2026,6,**kwargs)

    def test_elected_scope_is_national_for_president_and_municipal_for_councillors(self):
        result = q.elected(2022,1,'SP')
        self.assertEqual(result['total'],1)
        self.assertEqual(result['rows'][0]['id'],'p2')
        self.assertEqual(q.elected(2024,13,'SP')['total'],None)
        elected = q.elected(2022,6,'SP')
        self.assertEqual(elected['rows'][0]['nome'],'Ana')
