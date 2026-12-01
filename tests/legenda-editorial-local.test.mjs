import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { partyStory, stateStickers } from '../src/data/legendaRelato.js';

const output = resolve(`.legenda-editorial-${process.pid}.mjs`);
let views;
before(async () => {
  const result = await build({
    entryPoints: ['src/components/LegendaRelato.jsx'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    loader: { '.css': 'empty' },
    jsx: 'automatic',
  });
  await writeFile(output, result.outputFiles[0].text);
  views = await import(pathToFileURL(output).href);
});
after(() => unlink(output).catch(() => {}));
const render = (name, props) => renderToStaticMarkup(React.createElement(views[name], props));

test('the original party stickers work in the first observed year, with no invented comparison', () => {
  const story = partyStory([
    { ano: 2002, partido: 'PT', id_partido: '13-PT', legenda: 10, nominais: 90 },
  ]);
  assert.equal(story.parties[0].rate, 10);
  assert.equal(story.parties[0].delta, null);
  const html = render('PartyStickerSection', {
    story,
    cargo: 'DEPUTADO FEDERAL',
    hideOfficeTabs: true,
  });
  assert.ok(html.includes('vj-praguinhas'));
  assert.ok(html.includes('PT'));
});

test('opening cards expose every observed year rather than only the last two', () => {
  const series = [2002, 2006, 2010, 2014, 2018, 2022, 2026].map((ano) => ({ ano, rate: 10 }));
  const html = render('PanoramaSection', { stories: [{ cargo: 'DEPUTADO FEDERAL', series }] });
  for (const point of series) assert.ok(html.includes(`>${point.ano}</button>`));
  assert.ok(html.includes('vj-pano-years'));
});

test('large benches use short pages while retaining the entire photographic plenary', () => {
  const seats = Array.from({ length: 20 }, (_, i) => ({
    id: String(i),
    nome: `Pessoa ${i}`,
    partido: `Partido ${i}`,
    uf: 'SP',
    votos: 100,
  }));
  const html = render('PlenaryExplorer', {
    cargo: 'DEPUTADO FEDERAL',
    ano: 2026,
    uf: 'SP',
    town: '',
    native: {
      years: [2026],
      placeLabel: 'SP',
      applicable: true,
      towns: { data: [] },
      resumo: { data: { partidos: [] } },
      benches: seats.map((s) => ({ partido: s.partido, cadeiras: 1, rate: 10 })),
      plenary: { seats, loading: false, error: false },
    },
  });
  const sidebar = html.slice(
    html.indexOf('vj-clean-parties'),
    html.indexOf('</ul>', html.indexOf('vj-clean-parties')),
  );
  assert.equal((sidebar.match(/class="vj-party-pill"/g) || []).length, 6);
  assert.ok(html.includes('Pr\u00f3ximos partidos'));
  assert.ok(html.includes('Plen' + String.fromCodePoint(225) + 'rio com 20 cadeiras eleitas'));
});

test('the original state wall retains the national columns and the selected first-year counts', () => {
  const rows = [{ ano: 2002, uf: 'SP', partido: 'PT', legenda: 10, nominais: 90 }];
  const byCargo = { 'DEPUTADO FEDERAL': rows };
  const stickers = stateStickers(byCargo, ['DEPUTADO FEDERAL'], ['SP', 'DF']);
  assert.equal(stickers[0].after, 10);
  assert.equal(stickers[0].delta, null);
  const html = render('StateStickerWall', {
    stickers,
    rowsByCargo: byCargo,
    offices: ['DEPUTADO FEDERAL'],
    ufs: ['SP', 'DF'],
    stateNames: { SP: 'Sï¿½o Paulo' },
  });
  assert.ok(html.includes('vj-uf-sticker'));
  assert.ok(html.includes('--uf-count:2'));
});

test('the original photographic plenary renders native data and independent benches', () => {
  const html = render('PlenaryExplorer', {
    cargo: 'DEPUTADO FEDERAL',
    ano: 2026,
    uf: 'SP',
    town: '',
    native: {
      years: [2026, 2022, 2002],
      scopeKey: 'SP2026',
      applicable: true,
      placeLabel: 'Sï¿½o Paulo',
      towns: { data: [] },
      resumo: { data: { partidos: [] } },
      benches: [{ partido: 'PT', cadeiras: 1, rate: 10 }],
      plenary: {
        seats: [
          {
            id: 'native-id',
            nome: 'Ana',
            partido: 'PT',
            uf: 'SP',
            votos: 100,
            resultado: 'ELEITO POR QP',
            foto_url: '/api/legenda-investigacao/local/fotos/native-id',
          },
        ],
        loading: false,
        error: false,
      },
    },
  });
  assert.ok(html.includes('vj-bench-sidebar'));
  assert.ok(html.includes('vj-hemicycle-svg'));
  assert.ok(html.includes('vj-seat-spotlight'));
  assert.ok(html.includes('/api/legenda-investigacao/local/fotos/native-id'));
  assert.ok(html.includes('Ana'));
});
