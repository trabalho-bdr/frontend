import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute } from '../src/data/routes.js';
import { researchQuestions } from '../src/data/questions.js';
import { questionDestinations } from '../src/data/exhibition.js';
test('all ten question destinations survive hash navigation and reload', () => {
  for (const q of researchQuestions) {
    const [page, story] = questionDestinations[q.id];
    const hash =
      '#' + new URLSearchParams({ page, story, q1_ano: '2024', q1_uf: 'MA', q1_partido: 'PT' });
    const route = parseRoute(hash);
    assert.equal(route.page, page);
    assert.equal(route.story, story);
    assert.notEqual(route.page, 'inicio');
    assert.notEqual(route.page, 'perguntas');
    assert.equal(route.context.q1_partido, 'PT');
  }
});
test('acervo pages are recognized instead of falling back to the cover', () => {
  for (const page of ['perguntas', 'legendas', 'territorios', 'candidatos'])
    assert.equal(parseRoute('#page=' + page).page, page);
});
test('legacy question links preserve the question and context', () => {
  const r = parseRoute('#page=investigacoes&q=8&q1_uf=MA');
  assert.equal(r.story, '8');
  assert.equal(r.context.q1_uf, 'MA');
});
test('back and forward hashes restore exact question and historical year', () => {
  assert.equal(parseRoute('#page=perguntas&story=5&q1_ano=2016').context.q1_ano, '2016');
  assert.equal(parseRoute('#page=perguntas&story=10').story, '10');
  assert.equal(parseRoute('#inicio').page, 'inicio');
});

test('old publicity and financial links resolve inside money without losing historical scope', () => {
  for (const hash of [
    '#page=adesivos&q1_ano=2016&q1_uf=MA&q1_municipioId=2112209',
    '#page=plenario&story=custo&q1_ano=2016&q1_uf=MA&q1_municipioId=2112209',
    '#page=plenario&story=gastos&q1_ano=2016&q1_uf=MA&q1_municipioId=2112209',
  ]) {
    const r = parseRoute(hash);
    assert.equal(r.page, 'campanhas');
    assert.equal(r.theme, 'dinheiro');
    assert.equal(r.context.q1_ano, '2016');
    assert.equal(r.context.q1_municipioId, '2112209');
    assert.notEqual(r.page, 'inicio');
  }
});
test('retired chamber links open legend while individual campaigns retain their destination', () => {
  assert.equal(parseRoute('#page=plenario&story=proporcional').page, 'partidos');
  const r = parseRoute('#page=campanhas&story=candidatura&q1_candidaturaId=example');
  assert.equal(r.story, 'candidatura');
  assert.equal(r.context.q1_candidaturaId, 'example');
});

test('retired filing links open the person profile preserving identity and election', () => {
  const r = parseRoute(
    '#page=arquivo&story=fichario&q1_pessoaId=person&q1_candidaturaId=election&q1_ano=2020&q1_partido=PSC',
  );
  assert.equal(r.page, 'candidatos');
  assert.equal(r.story, 'perfil');
  assert.equal(r.context.q1_pessoaId, 'person');
  assert.equal(r.context.q1_candidaturaId, 'election');
  assert.equal(r.context.q1_ano, '2020');
  assert.equal(r.context.q1_partido, 'PSC');
});

test('retired voting topics resolve to the central legend investigation with context', () => {
  for (const [page, story] of [
    ['plenario', 'proporcional'],
    ['plenario', ''],
    ['partidos', 'representacao'],
  ]) {
    const route = parseRoute(
      '#' +
        new URLSearchParams({
          page,
          story,
          q1_ano: '2020',
          q1_cargo: 'VEREADOR',
          q1_uf: 'CE',
          q1_municipioId: '2304400',
          q1_partido: 'PT',
        }),
    );
    assert.equal(route.page, 'partidos');
    assert.equal(route.story, 'legenda');
    assert.equal(route.theme, 'voto');
    assert.equal(route.context.q1_ano, '2020');
    assert.equal(route.context.q1_municipioId, '2304400');
    assert.equal(route.context.q1_partido, 'PT');
  }
});
