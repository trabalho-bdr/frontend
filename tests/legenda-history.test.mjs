import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const input = resolve('tests/fixtures/legacy/legenda-comparison.jsx');
const output = resolve(`.legenda-history-test-${process.pid}.mjs`);
let ComparisonTable, PartyComparison, View, LegendaCandidate, ElectedStickers;
before(async () => {
  const source = await readFile(input, 'utf8');
  const result = await build({
    stdin: {
      contents:
        source +
        '\nexport {ComparisonTable, PartyComparison, LegendaCandidate};\nexport {ElectedStickers} from "../../../src/components/LegendaStory.jsx";',
      resolveDir: dirname(input),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    loader: { '.css': 'empty' },
    jsx: 'automatic',
  });
  await writeFile(output, result.outputFiles[0].text);
  ({
    ComparisonTable,
    PartyComparison,
    default: View,
    LegendaCandidate,
    ElectedStickers,
  } = await import(pathToFileURL(output).href));
});
after(async () => {
  await unlink(output).catch(() => {});
});
const render = (rows, extra = {}) =>
  renderToStaticMarkup(
    React.createElement(ComparisonTable, {
      rows,
      cargo: 'VEREADOR',
      ano: 2024,
      expanded: null,
      onYear() {},
      onOpen() {},
      renderDetail: (p) =>
        React.createElement('div', { 'data-fixture-detail': p.id }, 'Detail ' + p.name),
      ...extra,
    }),
  );

test('overview precedes filters and no state is preselected', () => {
  const html = renderToStaticMarkup(React.createElement(View));
  assert.ok(html.indexOf('ls-explore-title') < html.indexOf('ls-filters'));
  assert.ok(html.includes('Escolha um estado'));
  assert.ok(html.includes('Seis estados disponíveis'));
  assert.ok(html.includes('disabled=""'));
  assert.ok(!html.includes('<table'));
  assert.ok(!html.includes('<details'));
});

test('candidate cards use the catalog portrait and label reference years', () => {
  const html = renderToStaticMarkup(
    React.createElement(LegendaCandidate, {
      year: 2020,
      candidate: {
        nome: 'Fixture Person',
        foto_url: '/api/catalogo/fotos/fixture',
        foto_ano: 2024,
      },
    }),
  );
  assert.ok(html.includes('src="/api/catalogo/fotos/fixture"'));
  assert.ok(html.includes('Foto de referência / 2024'));
  assert.ok(html.includes('Fotografia oficial de Fixture Person'));
});

test('candidate cards identify unavailable photographs without substituting a face', () => {
  const html = renderToStaticMarkup(
    React.createElement(LegendaCandidate, {
      year: 2024,
      candidate: { nome: 'Fixture Person', foto_url: null },
    }),
  );
  assert.ok(html.includes('Sem foto'));
  assert.ok(!html.includes('<img'));
});

test('the percentage exposes the exact numerator and denominator of that election', () => {
  const html = render([
    { id_partido: 1, partido: 'FixtureA', ano: 2024, legenda: 50, nominais: 950 },
  ]);
  assert.ok(
    html.includes('50 votos na legenda ÷ 1.000 votos válidos do próprio partido, em 2024.'),
  );
  assert.ok(html.includes('5% de legenda'));
});

test('comparison displays every party without leader lines or a selection cap', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    id_partido: i,
    partido: 'Fixture ' + i,
    ano: 2024,
    legenda: 5,
    nominais: 95,
  }));
  const html = render(rows);
  assert.equal((html.match(/<tbody>/g) || []).length, 30);
  assert.ok(html.includes('Fixture 29'));
  assert.ok(!html.includes('<svg'));
  assert.ok(!html.includes('data-fixture-detail'));
});

test('missing party elections remain missing while zero is a genuine value', () => {
  const html = render([
    { id_partido: 1, partido: 'FixtureOld', ano: 2020, legenda: 10, nominais: 90 },
    { id_partido: 2, partido: 'FixtureNew', ano: 2024, legenda: 0, nominais: 95 },
  ]);
  assert.ok(html.includes('FixtureOld, 2020: 10% de legenda. Abrir detalhe.'));
  assert.ok(html.includes('FixtureOld, 2024: sem percentual disponível. Abrir detalhe.'));
  assert.ok(html.includes('FixtureNew, 2024: 0% de legenda. Abrir detalhe.'));
  assert.ok(html.includes('Sem dado'));
});

test('only the selected party opens its inline detail for the chosen election', () => {
  const rows = [
    { id_partido: 1, partido: 'FixtureA', ano: 2024, legenda: 5, nominais: 95 },
    { id_partido: 2, partido: 'FixtureB', ano: 2024, legenda: 5, nominais: 95 },
  ];
  const html = render(rows, { expanded: '2' });
  assert.equal((html.match(/data-fixture-detail=/g) || []).length, 1);
  assert.ok(html.includes('Detail FixtureB'));
  assert.ok(!html.includes('Detail FixtureA'));
  assert.equal((html.match(/width:5%/g) || []).length, 2);
});

test('year columns follow the actual data coverage and the office', () => {
  const rows = [
    { id_partido: 1, partido: 'FixtureA', ano: 2018, legenda: 5, nominais: 95 },
    { id_partido: 1, partido: 'FixtureA', ano: 2022, legenda: 4, nominais: 96 },
  ];
  const html = render(rows, { cargo: 'DEPUTADO FEDERAL', ano: 2022 });
  assert.ok(html.includes('>2018</button>'));
  assert.ok(html.includes('>2022</button>'));
  assert.ok(!html.includes('>2024</button>'));
  assert.ok(!html.includes('>2002</button>'));
});

test('connected points retain true zeroes, gaps and every party on a common scale', () => {
  const rows = [
    { id_partido: 1, partido: 'FixtureZero', ano: 2020, legenda: 0, nominais: 100 },
    { id_partido: 1, partido: 'FixtureZero', ano: 2024, legenda: 10, nominais: 90 },
    { id_partido: 2, partido: 'FixtureGap', ano: 2024, legenda: 5, nominais: 95 },
  ];
  const html = renderToStaticMarkup(
    React.createElement(PartyComparison, {
      rows,
      cargo: 'VEREADOR',
      ano: 2024,
      onYear() {},
      onOpen() {},
    }),
  );
  assert.equal((html.match(/class="vl-dot-connector"/g) || []).length, 1);
  assert.ok(html.includes('2020: 0%; 2024: 10%'));
  assert.ok(html.includes('2020: sem dado; 2024: 5%'));
  assert.ok(html.includes('left:0%'));
  assert.ok(html.includes('left:100%'));
});
test('the first render explains the broad scope before requiring a state', () => {
  const html = renderToStaticMarkup(React.createElement(View));
  assert.ok(html.includes('ls-explore-title'));
  assert.ok(!html.includes('<details'));
  assert.ok(!html.includes('<table'));
  assert.ok(!html.includes('ls-growth-grid'));
});

test('elected stickers link to the person profile and preserve the candidature and election', () => {
  const html = renderToStaticMarkup(
    React.createElement(ElectedStickers, {
      people: [{ id: 'candidate-7', id_candidato: 'person-4', nome: 'Pessoa Exemplo', votos: 100 }],
      party: 'Sigla',
      year: 2022,
    }),
  );
  const href = html.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
  const params = new URLSearchParams(href.slice(1));
  assert.equal(params.get('page'), 'candidatos');
  assert.equal(params.get('story'), 'perfil');
  assert.equal(params.get('q1_pessoaId'), 'person-4');
  assert.equal(params.get('q1_candidaturaId'), 'candidate-7');
  assert.equal(params.get('q1_ano'), '2022');
  assert.ok(html.includes('Abrir perfil de Pessoa Exemplo'));
});
