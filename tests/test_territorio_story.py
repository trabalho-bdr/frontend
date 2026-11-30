import unittest
from types import SimpleNamespace
import test_catalog as fixtures
import test_pesquisa as research_fixtures
from questions.q03_territorio_voto_abstencao.service import party_profiles, calculate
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

if __name__=='__main__':
    unittest.main()
