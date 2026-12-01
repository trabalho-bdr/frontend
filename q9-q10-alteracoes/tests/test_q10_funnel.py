"""Contrato do funil da Q10: SQL parametrizado, validação e formato; sem rede."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from fastapi import HTTPException  # noqa: E402
from questions.q10_trajetorias import funnel  # noqa: E402


class FunnelTest(unittest.TestCase):
    def test_formata_grupos_e_usa_parametro(self):
        chamadas = []

        def fake(sql, params=()):
            chamadas.append((sql, params))
            self.assertEqual(sql.count("?"), len(params))
            return [
                dict(venceu_na_estreia=False, pessoas=200, disputaram_2=50, disputaram_3=20, disputaram_4=10, disputaram_5=4),
                dict(venceu_na_estreia=True, pessoas=100, disputaram_2=80, disputaram_3=60, disputaram_4=40, disputaram_5=20),
            ]

        out = funnel.calcular(fake, 2014)
        self.assertEqual(chamadas[0][1], [2014])
        self.assertEqual(out["grupos"]["perdeu"]["passos"][1]["por_100"], 25.0)
        self.assertEqual(out["grupos"]["venceu"]["passos"][4]["por_100"], 20.0)
        self.assertEqual(out["grupos"]["perdeu"]["passos"][0]["por_100"], 100.0)

    def test_sql_exclui_suplementar_e_limita_ufs(self):
        sql = (Path(__file__).resolve().parents[1] / "server/questions/q10_trajetorias/sql/funnel_01.sql").read_text()
        self.assertIn("NOT ILIKE '%SUPLEMENTAR%'", sql)
        self.assertIn("'CE','MA','MS','RJ','RN','RS'", sql)

    def test_rejeita_coorte_sem_acompanhamento(self):
        for ano in (2003, 2015, 2024):
            with self.assertRaises(HTTPException):
                funnel.calcular(lambda *a: [], ano)


if __name__ == "__main__":
    unittest.main()
