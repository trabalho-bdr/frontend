import sys
from pathlib import Path
import unittest
from unittest.mock import patch

import duckdb

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from questions.q09_publicidade import cloud
from questions.q09_publicidade.cloud_text import expressions


class Q9Cloud(unittest.TestCase):
    def test_text_keeps_phrases_and_counts_each_expression_once(self):
        self.assertEqual(expressions("SERVIÇOS, MATERIAIS GRÁFICOS; material gráfico"), {
            "material", "grafico", "material grafico",
        })
        self.assertIn("carro de som", expressions("CARRO DE SOM"))
        self.assertIn("impulsionamento de conteudo", expressions("IMPULSIONAMENTO DE CONTEÚDO"))

    def test_expense_identity_candidate_counts_and_original_evidence(self):
        with duckdb.connect() as con:
            con.execute("""
                CREATE TABLE eleicao AS SELECT 1 id_eleicao, 2024 ano, 'PREFEITO' cargo;
                CREATE TABLE candidatura AS SELECT * FROM
                    (VALUES ('a',1,'MA','A',1,'100'), ('b',1,'MA','B',1,'100'), ('c',1,'CE','C',1,'200'))
                    t(id_candidatura,id_eleicao,uf,nome_urna,id_partido,id_municipio);
                CREATE TABLE partido AS SELECT * FROM (VALUES (1,'PT'),(1,'PT')) t(id_partido,sigla);
                CREATE TABLE municipio AS SELECT '100' id_municipio, 'Cidade MA' nome;
                CREATE TABLE despesa_candidatura AS SELECT * FROM
                    (VALUES (1,'a','SANTINHO SANTINHO',20), (1,'a','SANTINHO SANTINHO',20),
                            (2,'a','SANTINHOS',30), (3,'b','SANTINHOS',NULL), (4,'c','SANTINHOS',100))
                    t(id_despesa,id_candidatura,categoria,valor);
            """)

            def consult(sql, params=()):
                cursor = con.execute(sql, params)
                columns = [column[0] for column in cursor.description]
                return [dict(zip(columns, row)) for row in cursor.fetchall()]

            cloud.load_index.cache_clear()
            self.addCleanup(cloud.load_index.cache_clear)
            refs = {name: name for name in ("eleicao", "candidatura", "partido", "municipio", "despesa_candidatura")}
            with patch.object(cloud.repository, "_fontes", return_value=refs):
                index = cloud.load_index(consult, 1, 2024, "PREFEITO", "MA", "100", "PT")
                term = cloud.explore(index, "Santinhos", "physical")["termos"][0]
                self.assertEqual((term["registros"], term["valor"], term["candidaturas"], term["sem_valor"]), (3, 50, 2, 1))
                detail = cloud.evidence(consult, cloud.explore(index, term="santinho"), 0)
                self.assertEqual([row["id_despesa"] for row in detail["lancamentos"]], [2, 1, 3])
                self.assertEqual(detail["lancamentos"][1]["descricao"], "SANTINHO SANTINHO")
                self.assertEqual(detail["lancamentos"][0]["municipio"], "Cidade MA")
                scoped = cloud.load_index(consult, 1, 2024, "PREFEITO", "MA", "100", "PT", "a")
                self.assertEqual(cloud.explore(scoped, "Santinhos")["termos"][0]["candidaturas"], 1)
                detail = cloud.evidence(consult, cloud.explore(scoped, term="santinho"), 0)
                self.assertEqual([row["id_despesa"] for row in detail["lancamentos"]], [2, 1])
