"""Exercise the real Q9 summary SQL with a local electoral slice."""

from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import duckdb

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from questions.q09_publicidade import repository


class MoneyDistributionQuery(unittest.TestCase):
    def test_2026_and_party_use_the_same_summary_query(self):
        with duckdb.connect() as con:
            con.execute("""
                CREATE TABLE eleicao AS SELECT 1 id_eleicao, 2026 ano, 'SENADOR' cargo;
                CREATE TABLE candidatura AS SELECT * FROM
                    (VALUES ('a', 1, 'CE', 1, '100'), ('b', 1, 'CE', 2, '200'))
                    t(id_candidatura, id_eleicao, uf, id_partido, id_municipio);
                CREATE TABLE partido AS SELECT * FROM
                    (VALUES (1, 'PT', 'Partido dos Trabalhadores'), (1, 'PT', 'Partido dos Trabalhadores'),
                            (2, 'PSB', 'Partido Socialista Brasileiro'))
                    t(id_partido, sigla, nome);
                CREATE TABLE despesa_candidatura AS SELECT * FROM
                    (VALUES ('a', 'SANTINHOS', 30), ('a', 'PANFLETOS', 30), ('b', 'SANTINHOS', 40),
                            ('b', 'IMPULSIONAMENTO', 10))
                    t(id_candidatura, categoria, valor);
            """)

            def consult(sql, args=()):
                cursor = con.execute(sql, args)
                columns = [column[0] for column in cursor.description]
                return [dict(zip(columns, row)) for row in cursor.fetchall()]

            refs = {name: name for name in ("eleicao", "candidatura", "partido", "despesa_candidatura")}
            with patch.object(repository, "_fontes", return_value=refs):
                self.assertEqual(repository.opcoes(consult)["opcoes"][0]["ano"], 2026)
                baseline = repository.resumo(consult, 2026, "SENADOR")
                self.assertEqual(baseline["resumo"]["publicidade"], 110)
                historical = repository.resumo(consult, 2026, "SENADOR", historico=True)
                self.assertEqual(historical["grupos"], baseline["grupos"])
                self.assertEqual(historical["resumo"], baseline["resumo"])
                stats = historical["historico"]["modalidades"]
                self.assertEqual(stats["physical"], {"valor": 100, "mediana": 50, "frequencia": 1, "parcial": False})
                self.assertEqual(stats["digital"]["frequencia"], 0.5)
                self.assertEqual(repository.resumo(consult, 2026, "SENADOR", partido="pt")["resumo"]["publicidade"], 60)
                self.assertEqual(repository.resumo(consult, 2026, "SENADOR", uf="MA")["resumo"]["registros"], 0)
                self.assertEqual(
                    [row["sigla"] for row in repository.scope_parties(consult, 2026, "SENADOR", "CE")],
                    ["PSB", "PT"],
                )
                self.assertEqual(repository.scope_parties(consult, 2024, "SENADOR", "CE"), [])
                self.assertEqual(repository.scope_parties(consult, 2026, "SENADOR", "MA"), [])
                self.assertEqual(
                    [row["sigla"] for row in repository.scope_parties(consult, 2026, "SENADOR", "CE", "100")],
                    ["PT"],
                )
