import unittest
from types import SimpleNamespace
import test_catalog as fixtures
import test_pesquisa as research_fixtures
from questions.q03_territorio_voto_abstencao.service import (
    party_profiles,
    calculate,
    territory_history,
    municipality_power,
)
from fastapi import HTTPException


class TerritoryStoryTests(unittest.TestCase):
    setUp = fixtures.CatalogTests.setUp
    prepare = research_fixtures.ResearchTests.prepare
    query = research_fixtures.ResearchTests.query

    def test_profile_denominator_includes_votes_in_cities_without_selected_party(self):
        self.prepare()
        rows = party_profiles(dict(ano=2024, cargo='VEREADOR', uf=''), SimpleNamespace(query=self.query), 'populacao')['rows']
        self.assertEqual(len(rows), 2)
        for row in rows:
            self.assertEqual(row['total'], 200)
            self.assertEqual(row['municipios'], 2)
        self.assertEqual(sum(row['participacao'] for row in rows), 100)
        self.assertEqual(next(row['votos'] for row in rows if row['partido']=='PB'), 60)

    def test_turnout_counts_and_electorate_axis_preserve_conflicting_rates(self):
        self.prepare()
        f=dict(ano=2024,cargo='VEREADOR',uf='',partido='',municipio='')
        result=calculate(f,SimpleNamespace(query=self.query),'aptos','abstencao')
        first=next(r for r in result['rows'] if r['id']=='1')
        self.assertEqual(first['abstencoes'],21)
        self.assertEqual(first['x'],105)
        self.assertEqual(first['votos_validos'],100)
        self.con.execute("INSERT INTO Participacao_Eleitoral VALUES ('1',2024,NULL,999,100)")
        result=calculate(f,SimpleNamespace(query=self.query),'aptos','abstencao')
        self.assertIsNone(next(r for r in result['rows'] if r['id']=='1')['abstencao'])

    def test_unknown_metric_is_rejected(self):
        with self.assertRaises(HTTPException):
            party_profiles({},SimpleNamespace(query=self.query),'pib')

    def test_gdp_presence_concentration_and_population_filter(self):
        self.prepare()
        ctx=SimpleNamespace(query=self.query)
        f=dict(ano=2024,cargo='VEREADOR',uf='',partido='',municipio='')
        rows=party_profiles(f,ctx,'pib_pc')['rows']
        self.assertEqual({r['grupo'] for r in rows},{0,2})
        self.assertEqual(next(r for r in rows if r['partido']=='PB')['municipios_com_votos'],1)
        groups=party_profiles(f,ctx,'populacao')['rows']
        self.assertEqual(groups[0]['concentracao_media'],80)
        self.con.execute("UPDATE Censo_Municipio SET populacao=200000 WHERE id_municipio='2'")
        f['porte']='2'
        narrowed=party_profiles(f,ctx,'populacao')['rows']
        self.assertEqual(len(narrowed),1)
        self.assertEqual(narrowed[0]['total'],100)
        self.assertEqual(len(calculate(f,ctx,'pib_pc','abstencao')['rows']),1)

    def test_territory_history_and_municipality_power_across_2002_2024(self):
        self.prepare()
        # Add 2004 and 2020 mayors + governor + 2004 turnout to verify 2002-2024 longitudinal series
        self.con.execute(
            """
            INSERT INTO Participacao_Eleitoral VALUES ('1', 2004, NULL, 100, 15), ('2', 2004, NULL, 100, 20);
            INSERT INTO Eleicao VALUES
              ('m04', 2004, 'PREFEITO', '2004-10-03', 1, 'ORDINÁRIA'),
              ('m20', 2020, 'PREFEITO', '2020-11-15', 1, 'ORDINÁRIA'),
              ('g22', 2022, 'GOVERNADOR', '2022-10-02', 1, 'ORDINÁRIA');
            INSERT INTO Candidatura VALUES
              ('cm04', 'p1', 'm04', '2', 'b', 'RJ', 'Prefeito 2004', 20, 'SUPERIOR', 'APTO', NULL, NULL, 'm04'),
              ('cm20', 'p2', 'm20', '2', 'a', 'RJ', 'Outro José', 10, 'MÉDIO', 'APTO', NULL, NULL, 'm20'),
              ('cg22', 'p1', 'g22', NULL, 'b', 'CE', 'Gov Ceará', 20, 'SUPERIOR', 'APTO', NULL, NULL, 'cg22');
            INSERT INTO Resultado_Candidatura VALUES
              ('cm04', 1, 'ELEITO', 150),
              ('cm20', 1, 'ELEITO', 180),
              ('cg22', 1, 'ELEITO', 5000);
            """
        )
        ctx = SimpleNamespace(query=self.query)
        hist = territory_history({"uf": "", "porte": ""}, ctx, metric="populacao", cargo_poder="PREFEITO")
        self.assertEqual([r["ano"] for r in hist["abstencao_geral"]], [2004, 2024])
        self.assertEqual(hist["anos_poder"], [2004, 2020, 2024])

        pa = next(r for r in hist["poder_partidos"] if r["partido"] == "PA")
        pb = next(r for r in hist["poder_partidos"] if r["partido"] == "PB")
        self.assertEqual(pa["atual"], 1)
        self.assertEqual(pa["delta_historico"], 1)
        self.assertEqual(pb["atual"], 0)
        self.assertEqual(pb["delta_historico"], -1)
        self.assertEqual(len(hist["governadores"]), 1)
        self.assertEqual(hist["governadores"][0]["nome"], "Gov Ceará")

        city_rj = municipality_power("2", ctx)
        self.assertEqual([m["ano"] for m in city_rj["prefeitos"]], [2004, 2020, 2024])
        self.assertEqual(city_rj["prefeito_atual"]["id"], "mayor2")
        self.assertEqual(city_rj["prefeito_atual"]["turno"], 2)
        self.assertEqual(city_rj["prefeitos"][1]["evento"], "troca_partido")
        self.assertEqual(city_rj["prefeitos"][2]["evento"], "reeleito")

    def test_general_trajectory_does_not_wait_for_elected_history(self):
        self.prepare()
        calls=[]
        def query(sql,params):
            calls.append(sql)
            return self.query(sql,params)
        result=territory_history({},SimpleNamespace(query=query),include_power=False)
        self.assertEqual(len(calls),1)
        self.assertNotIn('poder_partidos',result)
        self.assertEqual(len(result['abstencao_geral']),1)
        self.assertAlmostEqual(result['abstencao_geral'][0]['abstencao'],100*51/205)

if __name__=='__main__':
    unittest.main()
