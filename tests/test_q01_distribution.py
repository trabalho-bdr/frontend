import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import duckdb
from fastapi import HTTPException

from questions.q01_custo_cadeira import service
from questions.shared.context import ResearchContext

REAL_STORY_BASE = service.STORY_BASE


class CostDistributionTests(unittest.TestCase):
    def setUp(self):
        self.con = duckdb.connect()
        self.addCleanup(self.con.close)
        self.con.execute(f"ATTACH ':memory:' AS {service.DB}")
        self.con.execute(f"CREATE TABLE {service.DB}.main.Eleicao AS SELECT * FROM (VALUES (2024), (2026)) t(ano)")
        self.con.execute("""
            CREATE TABLE candidates(
                id VARCHAR, nome VARCHAR, ano INT, cargo VARCHAR, uf VARCHAR, municipio_id VARCHAR,
                municipio VARCHAR, partido VARCHAR, votos INT, situacao VARCHAR,
                situacao_registro VARCHAR, gastos DOUBLE
            )
        """)
        self.con.execute("""
            INSERT INTO candidates VALUES
            ('1','A',2024,'VEREADOR','CE','10','Cidade A','P',60,'ELEITO','DEFERIDO',150),
            ('2','B',2024,'VEREADOR','CE','10','Cidade A','P',40,'SUPLENTE','DEFERIDO',30),
            ('3','C',2024,'VEREADOR','CE','10','Cidade A','P',10,'NAO_ELEITO','DEFERIDO',20),
            ('4','D',2024,'VEREADOR','CE','10','Cidade A','P',NULL,'INDEFINIDO','RENÚNCIA',50),
            ('5','E',2024,'VEREADOR','CE','10','Cidade A','P',NULL,'INDEFINIDO','INDEFERIDO','nan'),
            ('6','F',2024,'VEREADOR','CE','10','Cidade A','P',50,'ELEITO','DEFERIDO',NULL),
            ('7','G',2024,'VEREADOR','CE','10','Cidade A','P',NULL,'INDEFINIDO','CANCELADO',-1),
            ('8','H',2024,'VEREADOR','CE','10','Cidade A','P',NULL,'NAO_ELEITO','DEFERIDO',0),
            ('9','I',2024,'VEREADOR','CE','11','Cidade B','P',NULL,'NAO_ELEITO','DEFERIDO',0),
            ('10','J',2026,'DEPUTADO ESTADUAL','CE',NULL,NULL,'P',80,'ELEITO','DEFERIDO',0)
        """)
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.context = ResearchContext(self.query, Path(folder))
        self.enterContext(patch.object(service, "STORY_BASE", "WITH b AS (SELECT * FROM candidates)"))

    def query(self, sql, params):
        cursor = self.con.execute(sql, params)
        columns = [column[0] for column in cursor.description]
        return [dict(zip(columns, row)) for row in cursor.fetchall()]

    def test_story_uses_one_cohort_and_keeps_unresolved_expenses_separate(self):
        data = service.distribution(2024, "VEREADOR", "CE", "P", "10", self.context)
        summary = data["summary"]
        self.assertEqual((summary["total"], summary["valor"], summary["com_valor"]), (250, 125, 5))
        self.assertEqual((summary["gasto_indefinidos"], summary["gasto_suplentes"]), (50, 30))
        self.assertEqual(summary["registros_indefinidos"]["RENÚNCIA"], 1)
        self.assertEqual((summary["apenas_eleitos"], summary["media_eleitos"]), (75, 150))
        self.assertEqual(sum(band["candidaturas"] for band in data["faixas"]), 4)
        self.assertEqual(data["topo"], [150])
        self.assertEqual([seat["gastos"] for seat in data["assentos"]], [150, None])
        self.assertEqual([city["valor"] for city in data["municipios"]], [125, None])
        self.assertEqual(data["concentracao"], dict(candidaturas=5, total=250, selecionadas=1, topo=150))

    def test_seats_keep_both_cost_extremes_when_above_limit(self):
        self.con.execute("DELETE FROM candidates")
        self.con.executemany(
            "INSERT INTO candidates VALUES (?, ?, 2024, 'VEREADOR', 'CE', '10', 'Cidade A', 'P', ?, 'ELEITO', 'DEFERIDO', ?)",
            [(f"c{i}", f"Nome {i}", 1000 - i, float(i * 10)) for i in range(180)],
        )
        data = service.distribution(2024, "VEREADOR", "CE", "P", "10", self.context)
        expenses = [seat["gastos"] for seat in data["assentos"]]
        self.assertEqual(len(expenses), 150)
        self.assertIn(0.0, expenses)
        self.assertIn(1790.0, expenses)

    def test_2026_is_dynamic_and_accepts_declared_zero(self):
        options = service.story_options(None, "", "", "", self.context)
        self.assertIn({"ano": 2026, "cargo": "DEPUTADO ESTADUAL", "uf": "CE"}, options["eleicoes"])
        data = service.distribution(2026, "DEPUTADO ESTADUAL", "CE", "", "", self.context)
        self.assertEqual(data["summary"]["valor"], 0)
        self.assertEqual(data["inflation"], {})
        empty = service.distribution(2026, "DEPUTADO ESTADUAL", "RN", "", "", self.context)
        self.assertIsNone(empty["summary"])

    def test_calendar_and_territory_for_each_office(self):
        for office, years in service.STORY_YEARS.items():
            for year in years:
                with self.subTest(office=office, year=year):
                    scope = service.story_scope(year, office, "CE", "P", "10")
                    self.assertEqual(scope["ano"], year)
                    self.assertEqual(scope["uf"], "" if office == "PRESIDENTE" else "CE")
                    self.assertEqual(scope["municipio"], "10" if office in service.MUNICIPAL_OFFICES else "")
            with self.assertRaises(HTTPException):
                service.story_scope(2024 if 2024 not in years else 2026, office, "")
        for office in ("VICE-PRESIDENTE", "VICE-GOVERNADOR", "VICE-PREFEITO", "1º SUPLENTE SENADOR", "DEPUTADO DISTRITAL"):
            with self.assertRaises(HTTPException):
                service.story_scope(2022, office, "")

    def test_prefeito_uses_city_scope_and_zero_winners_have_no_ratio(self):
        self.con.execute("INSERT INTO candidates SELECT 'P' || id, nome, ano, 'PREFEITO', uf, municipio_id, municipio, partido, votos, situacao, situacao_registro, gastos FROM candidates WHERE cargo='VEREADOR'")
        options = service.story_options(2024, "PREFEITO", "CE", "11", self.context)
        self.assertEqual(len(options["municipios"]), 2)
        data = service.distribution(2024, "PREFEITO", "CE", "P", "11", self.context)
        self.assertEqual(data["summary"]["total"], 0)
        self.assertIsNone(data["summary"]["valor"])
        self.assertEqual(len(data["municipios"]), 2)

    def test_presidential_base_counts_national_ticket_once_and_excludes_uf_replicas(self):
        db = service.DB + ".main"
        self.con.execute(f"DROP TABLE {db}.Eleicao")
        self.con.execute(f"""
            CREATE TABLE {db}.Eleicao(id_eleicao VARCHAR, ano INT, cargo VARCHAR, data DATE, turno INT, tipo_eleicao VARCHAR);
            CREATE TABLE {db}.Candidatura(id_candidatura VARCHAR, id_candidato VARCHAR, id_eleicao VARCHAR, uf VARCHAR, id_municipio VARCHAR, id_partido VARCHAR, nome_urna VARCHAR, numero_urna INT, escolaridade_candidatura VARCHAR, situacao_registro VARCHAR, patrimonio DOUBLE, gastos_campanha_total DOUBLE, sequencial VARCHAR);
            CREATE TABLE {db}.Resultado_Candidatura(id_candidatura VARCHAR, turno INT, resultado VARCHAR, votos INT);
            CREATE TABLE {db}.Candidato(id_candidato VARCHAR, nome_civil VARCHAR, genero VARCHAR, raca VARCHAR, ocupacao VARCHAR, dt_nascimento DATE);
            CREATE TABLE {db}.Partido(id_partido VARCHAR, sigla VARCHAR);
            CREATE TABLE {db}.Municipio(id_municipio VARCHAR, nome VARCHAR);
            INSERT INTO {db}.Eleicao VALUES
                ('a',2022,'PRESIDENTE','2022-10-02',1,'ORDINARIA'),
                ('b',2022,'PRESIDENTE','2022-10-30',2,'ORDINARIA'),
                ('v',2022,'VICE-PRESIDENTE','2022-10-30',2,'ORDINARIA'),
                ('d',2022,'DEPUTADO FEDERAL','2022-10-02',1,'ORDINARIA');
            INSERT INTO {db}.Candidatura (id_candidatura,id_candidato,id_eleicao,uf,gastos_campanha_total) VALUES
                ('1','p','a','BR',100),('2','p','b','BRASIL',150),('3','p','b','CE',999),
                ('4','outro','a','BR',50),('5','vice','v','BR',1000),
                ('6','sp','d',' sp ',200),('7','df','d','DF',300),('8','sem_uf','d','BR',900);
            INSERT INTO {db}.Resultado_Candidatura VALUES
                ('2',2,'ELEITO',60),('4',1,'NAO ELEITO',30),('6',1,'ELEITO',20),('7',1,'ELEITO',30);
        """)
        with patch.object(service, "STORY_BASE", REAL_STORY_BASE):
            result = service.distribution(2022, "PRESIDENTE", "CE", "", "10", self.context)
            options = service.story_options(None, "", "", "", self.context)
            nationwide = service.distribution(2022, "DEPUTADO FEDERAL", "", "", "", self.context)
            state = service.distribution(2022, "DEPUTADO FEDERAL", " sp ", "", "", self.context)
        self.assertEqual((result["summary"]["candidaturas"], result["summary"]["eleitos"], result["summary"]["valor"]), (2, 1, 200))
        self.assertEqual(result["municipios"] + result["estados"], [])
        self.assertEqual(
            {item["uf"] for item in options["eleicoes"] if item["cargo"] == "DEPUTADO FEDERAL"},
            {"DF", "SP"},
        )
        self.assertEqual(nationwide["summary"]["valor"], 250)
        self.assertEqual([item["uf"] for item in nationwide["estados"]], ["DF", "SP"])
        self.assertEqual(state["summary"]["valor"], 200)
