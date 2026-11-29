"""Exercise the report against the real query on a small electoral fixture."""

from pathlib import Path
import sys
import unittest

import duckdb

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from questions.q09_publicidade import digital


class DigitalStoryQuery(unittest.TestCase):
    def test_coverage_filters_ranking_ties_and_independent_denominators(self):
        with duckdb.connect() as connection:
            connection.execute("""
                CREATE TABLE Eleicao AS SELECT * FROM
                    (VALUES (1, 2024, 'VEREADOR', 1), (2, 2022, 'PRESIDENTE', 1),
                            (3, 2026, 'PRESIDENTE', 1), (4, 2020, 'VEREADOR', 1))
                    t(id_eleicao, ano, cargo, turno);
                CREATE TABLE Candidatura AS
                    SELECT i::VARCHAR id_candidatura, i::VARCHAR id_candidato, 'Urna ' || i nome_urna,
                           CASE WHEN i=9 THEN 2 WHEN i=10 THEN 4 ELSE 1 END id_eleicao,
                           'CE' uf, CASE WHEN i=8 THEN '200' ELSE '100' END id_municipio,
                           CASE WHEN i=7 THEN 2 ELSE 1 END id_partido
                    FROM range(1, 12) t(i);
                CREATE TABLE Partido AS SELECT * FROM (VALUES (1,'PT'), (2,'PSB')) t(id_partido,sigla);
                CREATE TABLE Municipio AS SELECT '100' id_municipio, 'Cidade' nome;
                CREATE TABLE Despesa_Candidatura AS SELECT * FROM
                    (VALUES ('1','IMPULSIONAMENTO',50), ('2','IMPULSIONAMENTO',10),
                            ('3','IMPULSIONAMENTO',10), ('4','IMPULSIONAMENTO',10),
                            ('5','IMPULSIONAMENTO',10), ('6','IMPULSIONAMENTO',10),
                            ('7','IMPULSIONAMENTO',500), ('8','IMPULSIONAMENTO',500),
                            ('2','SANTINHOS',100), ('1','ALUGUEL DE IMOVEIS',300),
                            ('9','SANTINHOS',10), ('10','IMPULSIONAMENTO',NULL))
                    t(id_candidatura,categoria,valor);
            """)

            def consult(sql, params=()):
                cursor = connection.execute(sql, params)
                return [
                    dict(zip((column[0] for column in cursor.description), row))
                    for row in cursor.fetchall()
                ]

            result = digital.consultar_reportagem(consult, 2024, "VEREADOR", "CE", "100", "PT")
            self.assertEqual(result["status"], "partial")
            self.assertEqual(result["digital"], 100)
            self.assertEqual(result["publicidade"], 200)
            self.assertEqual(result["com_valor"], 6)
            self.assertEqual(result["candidaturas"], 7)
            self.assertEqual(result["usuarias"], 6)
            self.assertEqual(result["participacao"], 0.5)
            self.assertEqual(result["concentracao"], 0.9)
            self.assertEqual(result["maiores"], 90)
            self.assertEqual([row["posicao"] for row in result["ranking"]], [1, 2, 2, 2, 2])
            self.assertEqual(result["empatadas"], 1)

            report = digital.consultar_reportagem(consult)
            cells = {(row["ano"], row["cargo"]): row for row in report["celulas"]}
            self.assertEqual(cells[2022, "PRESIDENTE"]["status"], "zero")
            self.assertEqual(cells[2022, "VEREADOR"]["status"], "not-contested")
            self.assertEqual(cells[2026, "PRESIDENTE"]["status"], "unavailable")
            self.assertEqual(cells[2020, "VEREADOR"]["status"], "partial")
            self.assertIsNone(cells[2020, "VEREADOR"]["digital"])

            connection.execute("INSERT INTO Candidatura VALUES ('12','12','Urna 12',3,'CE',NULL,1)")
            connection.execute("INSERT INTO Despesa_Candidatura VALUES ('12','IMPULSIONAMENTO',25)")
            report = digital.consultar_reportagem(consult, 2026, "PRESIDENTE")
            self.assertEqual(report["status"], "ok")
            self.assertEqual(report["digital"], 25)
