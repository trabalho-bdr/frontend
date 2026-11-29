"""Exercise the real Q9 summary SQL with a local electoral slice."""

from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import duckdb

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from questions.q09_publicidade import repository
from core import database


class MoneyDistributionQuery(unittest.TestCase):
    def test_database_cache_accepts_category_array_for_sql_normalization(self):
        with duckdb.connect() as con:
            con.execute("""
                CREATE TABLE vw_q9_categorias (
                    categoria_original VARCHAR, categoria_padronizada VARCHAR,
                    grupo_despesa VARCHAR, eh_publicidade_sugerida BOOLEAN,
                    status_classificacao VARCHAR, requer_revisao BOOLEAN
                );
                INSERT INTO vw_q9_categorias VALUES
                    ('SANTINHOS', 'Santinhos', 'Materiais impressos', true, 'ALIAS_EXPLICITO', false),
                    (NULL, NULL, NULL, NULL, 'SEM_CATEGORIA', false);
            """)
            refs = {"vw_q9_categorias": "vw_q9_categorias"}
            with patch.object(database, "_open", return_value=con) as connection, patch.object(
                database, "_query_cache", {}
            ):
                arrays, source = repository._normalizacao(database._rows, refs, ["SANTINHOS", None])
                self.assertEqual(source, "views_q9")
                self.assertEqual(arrays[1], ["Santinhos", None])
                repository._normalizacao(database._rows, refs, ["SANTINHOS", None])
                connection.assert_called_once()

    def test_2026_and_party_use_the_same_summary_query(self):
        with duckdb.connect() as con:
            con.execute("""
                CREATE TABLE eleicao AS SELECT 1 id_eleicao, 2026 ano, 'SENADOR' cargo;
                CREATE TABLE candidatura AS SELECT * FROM
                    (VALUES ('a', 1, 'CE', 1, '100'), ('a', 1, 'CE', 1, '100'),
                            ('b', 1, 'CE', 2, '200'), ('c', 1, 'CE', 2, '200'))
                    t(id_candidatura, id_eleicao, uf, id_partido, id_municipio);
                CREATE TABLE partido AS SELECT * FROM
                    (VALUES (1, 'PT', 'Partido dos Trabalhadores'), (1, 'PT', 'Partido dos Trabalhadores'),
                            (2, 'PSB', 'Partido Socialista Brasileiro'))
                    t(id_partido, sigla, nome);
                CREATE TABLE despesa_candidatura AS SELECT * FROM
                    (VALUES ('a', 'SANTINHOS', 30), ('a', 'PANFLETOS', 30), ('b', 'SANTINHOS', 40),
                            ('b', 'IMPULSIONAMENTO', 10), ('c', 'IMPULSIONAMENTO', NULL))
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
                self.assertEqual(historical["historico"]["candidaturas_com_valor"], 2)
                self.assertEqual(stats["physical"], {
                    "valor": 100, "mediana": 50, "candidaturas": 2, "frequencia": 1, "parcial": False,
                })
                self.assertEqual(stats["digital"]["candidaturas"], 1)
                self.assertEqual(stats["digital"]["frequencia"], 0.5)
                self.assertTrue(stats["digital"]["parcial"])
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
