import sys
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'server'))
from legenda_investigacao import _legenda_resultados, legenda_disputa, legenda_panorama
from fastapi import HTTPException


class LegendaDossieTests(unittest.TestCase):
    def test_sql_executes_and_reconciles_a_complete_dispute(self):
        import duckdb
        con=duckdb.connect()
        self.addCleanup(con.close)
        con.execute("ATTACH ':memory:' AS pipeline_bdr_der_completo_v4")
        for sql in [
            'CREATE TABLE pipeline_bdr_der_completo_v4.main.Eleicao(id_eleicao INT,ano INT,cargo VARCHAR,turno INT,tipo_eleicao VARCHAR)',
            'CREATE TABLE pipeline_bdr_der_completo_v4.main.Municipio(id_municipio INT,nome VARCHAR,uf VARCHAR)',
            'CREATE TABLE pipeline_bdr_der_completo_v4.main.Partido(id_partido INT,sigla VARCHAR)',
            'CREATE TABLE pipeline_bdr_der_completo_v4.main.Votos_Partido_Municipio(id_eleicao INT,id_municipio INT,id_partido INT,turno INT,votos_legenda INT,votos_nominais INT)',
            'CREATE TABLE pipeline_bdr_der_completo_v4.main.Candidatura(id_candidatura VARCHAR,nome_urna VARCHAR,id_partido INT,id_eleicao INT,id_municipio INT,uf VARCHAR)',
            'CREATE TABLE pipeline_bdr_der_completo_v4.main.Resultado_Candidatura(id_candidatura VARCHAR,votos INT,resultado VARCHAR)',
            "INSERT INTO pipeline_bdr_der_completo_v4.main.Eleicao VALUES(1,2024,'VEREADOR',1,'ORDINÁRIA'),(2,2024,'VEREADOR',1,'SUPLEMENTAR')",
            "INSERT INTO pipeline_bdr_der_completo_v4.main.Municipio VALUES(1,'Cidade','CE'),(2,'Outra','CE')",
            "INSERT INTO pipeline_bdr_der_completo_v4.main.Partido VALUES(1,'A'),(2,'B')",
            'INSERT INTO pipeline_bdr_der_completo_v4.main.Votos_Partido_Municipio VALUES(1,1,1,1,100,300),(1,1,2,1,0,500),(1,2,2,1,900,900),(2,1,1,1,999,999)',
            "INSERT INTO pipeline_bdr_der_completo_v4.main.Candidatura VALUES('a','Ana',1,1,1,'CE'),('b','Bia',2,1,1,'CE'),('c','Caio',2,1,2,'CE')",
            "INSERT INTO pipeline_bdr_der_completo_v4.main.Resultado_Candidatura VALUES('a',300,'ELEITO POR QP'),('b',500,'SUPLENTE'),('c',900,'ELEITO POR MÉDIA')",
        ]:con.execute(sql)
        def run(sql,params):
            result=con.execute(sql.replace("{db}", "pipeline_bdr_der_completo_v4"),params)
            columns=[d[0] for d in result.description]
            return [dict(zip(columns,row)) for row in result.fetchall()]
        with patch('legenda_investigacao.read',side_effect=run):
            result=legenda_disputa(2024,'VEREADOR','CE','1')
            panorama=legenda_panorama()
        self.assertEqual(result['candidaturas'],2)
        self.assertEqual(sum(p['legenda'] for p in result['partidos']),100)
        self.assertEqual(result['comparacoes'][0]['eleito']['nome'],'Ana')
        self.assertEqual(result['comparacoes'][0]['nao_eleito']['nome'],'Bia')
        self.assertEqual(len(panorama['rows']),1)
        self.assertEqual(panorama['rows'][0]['legenda'],1000)

    def test_totals_not_multiplied_and_pairs_strictly_lower(self):
        votes=[{'id_partido':1,'partido':'A','legenda':100,'nominais':500},
               {'id_partido':2,'partido':'B','legenda':0,'nominais':600}]
        candidates=[{'id':'a','id_partido':1,'partido':'A','nome':'A','votos':300,'resultado':'ELEITO POR QP'},
                    {'id':'b','id_partido':1,'partido':'A','nome':'B','votos':200,'resultado':'ELEITO POR MÉDIA'},
                    {'id':'c','id_partido':2,'partido':'B','nome':'C','votos':400,'resultado':'SUPLENTE'},
                    {'id':'d','id_partido':2,'partido':'B','nome':'D','votos':200,'resultado':'NÃO ELEITO'},
                    {'id':'e','id_partido':2,'partido':'B','nome':'E','votos':100,'resultado':'INDEFERIDO'}]
        result=_legenda_resultados(votes,candidates+[candidates[0]])
        a=next(p for p in result['partidos'] if p['partido']=='A')
        self.assertEqual(a['legenda'],100)
        self.assertEqual(len(a['eleitos']),2)
        self.assertEqual(result['candidaturas'],5)
        self.assertEqual(len(result['comparacoes']),1)
        self.assertEqual(result['comparacoes'][0]['eleito']['id'],'a')
        self.assertEqual(result['comparacoes'][0]['nao_eleito']['id'],'c')

    def test_missing_votes_not_zero_and_no_false_comparisons(self):
        rows=[{'id':'a','id_partido':1,'partido':'A','nome':'A','votos':None,'resultado':'ELEITO'},
              {'id':'b','id_partido':2,'partido':'B','nome':'B','votos':10,'resultado':'SUPLENTE'}]
        result=_legenda_resultados([],rows)
        self.assertIsNone(result['partidos'][0]['nominais'])
        self.assertEqual(result['comparacoes'],[])

    def test_scope_rejects_combined_municipal_disputes_and_invalid_years(self):
        for args in [dict(ano=2024,cargo='VEREADOR',uf='CE'),
                     dict(ano=2026,cargo='DEPUTADO FEDERAL',uf='CE'),
                     dict(ano=2022,cargo='VEREADOR',uf='CE',municipio='1'),
                     dict(ano=2024,cargo='VEREADOR',uf='SP',municipio='1')]:
            with self.assertRaises(HTTPException):legenda_disputa(**args)

    def test_readonly_queries_and_parameter_binding(self):
        queries=[]
        def fake(sql,params):
            self.assertEqual(sql.count('?'),len(params))
            self.assertTrue(sql.lstrip().startswith('SELECT'))
            self.assertIn("NOT ILIKE '%SUPLEMENTAR%'",sql)
            queries.append((sql,params))
            return []
        with patch('legenda_investigacao.read',side_effect=fake):
            legenda_panorama()
            legenda_disputa(2024,'VEREADOR','CE',"1234567")
        self.assertEqual(len(queries),3)
        self.assertNotIn("1234567",queries[1][0])
        self.assertIn("1234567",queries[1][1])
        self.assertNotIn('Resultado_Candidatura',queries[1][0])
        self.assertNotIn('Votos_Partido_Municipio',queries[2][0])

if __name__=='__main__':unittest.main()
