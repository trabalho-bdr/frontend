"""Distribuição da Q1: SQL validado em DuckDB real (tabela `scoped` sintética) e contrato do serviço."""
import sys
import unittest
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1] / "server"
sys.path.insert(0, str(ROOT))
SQL = ROOT / "questions/q01_custo_cadeira/sql"


class DistributionTest(unittest.TestCase):
    def setUp(self):
        self.con = duckdb.connect()
        self.con.execute("CREATE TABLE scoped(ano INT, situacao VARCHAR, gastos DOUBLE)")
        rows = [(2024, "ELEITO", v) for v in (100, 200, 300, 400, 5000)]
        rows += [(2024, "NAO ELEITO", v) for v in (10, 20, 30, 40, 50)]
        rows += [(2024, "ELEITO", None), (2024, "NAO ELEITO", float("nan"))]
        self.con.executemany("INSERT INTO scoped VALUES (?,?,?)", rows)

    def run_sql(self, name):
        return self.con.execute((SQL / name).read_text()).fetchall()

    def test_resumo_ignora_ausentes_e_conta_todos_os_eleitos(self):
        eleitos, com_valor, soma, mediana, cands, total = self.run_sql("service_distribution_01.sql")[0]
        self.assertEqual(eleitos, 6)  # inclui o eleito sem despesa conhecida
        self.assertEqual(com_valor, 5)
        self.assertEqual(soma, 6000)
        self.assertEqual(mediana, 300)
        self.assertEqual(cands, 10)
        self.assertEqual(total, 6150)

    def test_topo_vem_em_ordem_decrescente(self):
        self.assertEqual([r[0] for r in self.run_sql("service_distribution_02.sql")], [5000, 400, 300, 200, 100])

    def test_concentracao_do_decil_superior(self):
        topo, total = self.run_sql("service_distribution_03.sql")[0]
        self.assertEqual(topo, 5000)  # 10 valores válidos: o decil 1 é a maior despesa
        self.assertEqual(total, 6150)

    def test_servico_monta_resposta_sem_nulos_falsos(self):
        from questions.q01_custo_cadeira import service

        con = self.con

        def query(sql, params=()):
            cur = con.execute(sql)
            cols = [d[0] for d in cur.description]
            return [dict(zip(cols, row)) for row in cur.fetchall()]

        class Ctx:
            pass

        Ctx.query = staticmethod(query)

        # Substitui candidate_scope por um prefixo vazio, pois `scoped` já existe na conexão de teste.
        service.candidate_scope = lambda f: ("", [])
        out = service.distribution({}, Ctx)
        self.assertEqual(out["topo"][0], 5000)
        self.assertAlmostEqual(out["concentracao_decil"], 5000 / 6150)
        self.assertEqual(out["eleitos"], 6)


if __name__ == "__main__":
    unittest.main()
