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
                    (VALUES ('a', 1, 'CE', 1), ('b', 1, 'CE', 2))
                    t(id_candidatura, id_eleicao, uf, id_partido);
                CREATE TABLE partido AS SELECT * FROM (VALUES (1, 'PT'), (2, 'PSB')) t(id_partido, sigla);
                CREATE TABLE despesa_candidatura AS SELECT * FROM
                    (VALUES ('a', 'SANTINHOS', 60), ('b', 'SANTINHOS', 40))
                    t(id_candidatura, categoria, valor);
            """)

            def consult(sql, args=()):
                cursor = con.execute(sql, args)
                columns = [column[0] for column in cursor.description]
                return [dict(zip(columns, row)) for row in cursor.fetchall()]

            refs = {name: name for name in ("eleicao", "candidatura", "partido", "despesa_candidatura")}
            with patch.object(repository, "_fontes", return_value=refs):
                self.assertEqual(repository.opcoes(consult)["opcoes"][0]["ano"], 2026)
                self.assertEqual(repository.resumo(consult, 2026, "SENADOR")["resumo"]["publicidade"], 100)
                self.assertEqual(repository.resumo(consult, 2026, "SENADOR", partido="pt")["resumo"]["publicidade"], 60)
                self.assertEqual(repository.resumo(consult, 2026, "SENADOR", uf="MA")["resumo"]["registros"], 0)
