import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  electionOutcome,
  electoralHistory,
  officeChanges,
  ballotYears,
  interrupted,
  officeLevel,
  trajectoryReading,
  trajectorySummary,
} from '../src/features/questions/q10_trajetorias/trajectory.js';
import { patternDistribution } from '../src/features/questions/q10_trajetorias/patterns.js';
import { trajectoryPortraits } from '../src/features/questions/q10_trajetorias/trajectoryPortrait.js';
import { catalogQuery } from '../src/catalog/logic.js';

test('símbolos distinguem eleição, suplência, derrota e resultado desconhecido', () => {
  for (const resultado of ['ELEITO', 'ELEITO POR QP', 'ELEITO POR MÉDIA']) {
    assert.equal(electionOutcome({ resultado }), 'elected');
  }
  for (const resultado of ['NÃO ELEITO', 'NAO_ELEITO', 'SUPLENTE']) {
    assert.equal(electionOutcome({ resultado }), 'not-elected');
  }
  for (const resultado of [null, '', 'INDEFINIDO', 'SEM INFORMAÇÃO', '2º TURNO']) {
    assert.equal(electionOutcome({ resultado }), 'unknown');
  }
  assert.equal(electionOutcome({ situacao: 'ELEITO', resultado: null }), 'elected');
  assert.equal(electionOutcome({ situacao: 'INDEFINIDO', resultado: 'ELEITO' }), 'unknown');
});

test('histórico mantém anos observados e identifica mudanças sem confundir partido com cargo', () => {
  const input = [
    { id: 'c', ano: 2024, cargo: 'PREFEITO', partido: 'B', situacao: 'ELEITO' },
    { id: 'a', ano: '2016', cargo: 'VEREADOR', partido: 'A', situacao: 'SUPLENTE' },
    { id: 'b', ano: 2020, cargo: 'VEREADOR', partido: 'B', situacao: 'ELEITO' },
    { id: 'd', ano: null, cargo: 'PREFEITO' },
  ];
  const history = electoralHistory(input);
  assert.deepEqual(
    history.map((row) => row.ano),
    [2016, 2020, 2024],
  );
  assert.deepEqual(officeChanges(history), [
    { from: 'VEREADOR', to: 'PREFEITO', fromYear: 2020, year: 2024 },
  ]);
  assert.equal(input[0].id, 'c');
  assert.deepEqual(electoralHistory([]), []);
});

test('cargo ausente não cria mudança e duas candidaturas no mesmo ano são preservadas', () => {
  const history = electoralHistory([
    { id: 'b', ano: 2020, cargo: 'PREFEITO' },
    { id: 'a', ano: 2020, cargo: null },
    { id: 'c', ano: 2024, cargo: 'PREFEITO' },
  ]);
  assert.equal(history.length, 3);
  assert.deepEqual(officeChanges(history), []);
});

test('busca longitudinal omite ano vazio e preserva nome acentuado e recorte', () => {
  const params = new URLSearchParams(
    catalogQuery({
      q: 'João Silva',
      ano: '',
      cargo: 'PREFEITO',
      uf: 'MA',
      municipio: '',
      limit: 8,
      offset: 0,
    }),
  );
  assert.equal(params.has('ano'), false);
  assert.equal(params.get('q'), 'João Silva');
  assert.equal(params.get('cargo'), 'PREFEITO');
  assert.equal(params.get('uf'), 'MA');
});

test('pictograma soma exatamente 100 unidades com desempate estável', () => {
  const groups = patternDistribution(
    ['unica', 'continua', 'retorno'].map((tipo) => ({ tipo, pessoas: 1 })),
  );
  assert.deepEqual(
    groups.map(({ units }) => units),
    [34, 33, 33],
  );
  assert.equal(groups[1].share, 100 / 3);
  assert.deepEqual(patternDistribution([]), []);
});

test('o eixo distingue cargos e o tracejado depende de eleição aplicável', () => {
  assert.equal(officeLevel('Deputado Distrital'), officeLevel('Deputado Estadual'));
  assert.ok(officeLevel('Presidente') > officeLevel('Prefeito'));
  assert.equal(officeLevel('VICE-PREFEITO'), 0);
  const municipal = { ano: 2016, cargo: 'VEREADOR', uf: 'MA' };
  const next = { ...municipal, ano: 2024 };
  const options = [
    { ...municipal, ano: 2020 },
    { ano: 2022, cargo: 'SENADOR', uf: 'MA' },
  ];
  assert.equal(interrupted(municipal, next, options), true);
  assert.equal(interrupted(municipal, next, options.slice(1)), false);
  assert.deepEqual(ballotYears([municipal, next], options), [2016, 2020, 2022, 2024]);
  assert.equal(ballotYears([{ ...municipal, ano: 2026 }]).at(-1), 2026);
  assert.equal(ballotYears([]).at(-1), 2024);
});

test('a leitura conta anos únicos e vitórias registradas', () => {
  const summary = trajectorySummary([
    { ano: 2016, cargo: 'VEREADOR', situacao: 'ELEITO' },
    { ano: 2016, cargo: 'VEREADOR', situacao: 'INDEFINIDO' },
    { ano: 2024, cargo: 'PREFEITO', situacao: 'NAO_ELEITO' },
  ]);
  assert.equal(summary.years.length, 2);
  assert.equal(summary.wins, 1);
  assert.equal(summary.hasReturn, true);
  assert.match(
    trajectoryReading(summary).join(' '),
    /2 eleições observadas e 1 vitória registrada/,
  );
});

test('o ponto selecionado prioriza seu retrato e mantém somente referências da mesma pessoa', () => {
  const early = { id: 'a', id_candidato: 'p', foto_url: '/a', foto_ano: 2020 };
  const recent = { id: 'b', id_candidato: 'p', foto_url: '/b', foto_ano: 2024 };
  const missing = { id: 'c', id_candidato: 'p' };
  const other = { id: 'd', id_candidato: 'q', foto_url: '/d', foto_ano: 2024 };
  const history = [early, recent, missing, other];
  assert.deepEqual(trajectoryPortraits(history, early), [
    { url: '/a', year: 2020, reference: false },
    { url: '/b', year: 2024, reference: true },
  ]);
  assert.deepEqual(trajectoryPortraits(history, missing)[0], {
    url: '/b',
    year: 2024,
    reference: true,
  });
  assert.deepEqual(trajectoryPortraits([missing, other], missing), []);
});
