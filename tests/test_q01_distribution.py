import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import duckdb

from questions.q01_custo_cadeira import service
from questions.shared.context import ResearchContext


class CostDistributionTests(unittest.TestCase):
    def setUp(self):
        self.con = duckdb.connect()
        self.addCleanup(self.con.close)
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

    def test_2026_is_dynamic_and_accepts_declared_zero(self):
        options = service.story_options(None, "", "", "", self.context)
        self.assertIn({"ano": 2026, "cargo": "DEPUTADO ESTADUAL", "uf": "CE"}, options["eleicoes"])
        data = service.distribution(2026, "DEPUTADO ESTADUAL", "CE", "", "", self.context)
        self.assertEqual(data["summary"]["valor"], 0)
        self.assertEqual(data["inflation"], {})
        empty = service.distribution(2026, "DEPUTADO ESTADUAL", "RN", "", "", self.context)
        self.assertIsNone(empty["summary"])
