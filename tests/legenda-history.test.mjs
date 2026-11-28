import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const input = resolve('src/components/VotosLegenda.jsx');
const output = resolve(`.legenda-history-test-${process.pid}.mjs`);
let History;
before(async () => {
  const source = await readFile(input, 'utf8');
  const result = await build({
    stdin: { contents: source + '\nexport {History};', resolveDir: dirname(input), loader: 'jsx' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    loader: { '.css': 'empty' },
    jsx: 'automatic',
  });
  await writeFile(output, result.outputFiles[0].text);
  ({ History } = await import(pathToFileURL(output).href));
});
after(async () => {
  await unlink(output).catch(() => {});
});
const render = (rows) =>
  renderToStaticMarkup(
    React.createElement(History, {
      rows,
      cargo: 'VEREADOR',
      ano: 2024,
      onYear() {},
      reference: false,
    }),
  );

test('all parties occupy independent history rows without leader lines', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    id_partido: i,
    partido: 'Fixture ' + i,
    ano: 2024,
    legenda: 5,
    nominais: 95,
  }));
  const html = render(rows);
  assert.equal((html.match(/class="vl-history-row"/g) || []).length, 30);
  assert.ok(html.includes('Fixture 29'));
  assert.ok(!html.includes('vl-label-guide'));
  assert.ok(!html.includes('vl-end-label'));
});

test('a party without the latest election retains a gap instead of a leader to a recent result', () => {
  const html = render([
    { id_partido: 1, partido: 'FixtureOld', ano: 2020, legenda: 10, nominais: 90 },
    { id_partido: 2, partido: 'FixtureNew', ano: 2024, legenda: 5, nominais: 95 },
  ]);
  assert.ok(html.includes('FixtureOld, 2020: 10%. Abrir eleição.'));
  assert.ok(!html.includes('aria-label="FixtureOld, 2024:'));
  assert.ok(html.includes('FixtureOld, 2024: sem percentual disponível'));
});

test('equal percentages stay at the same relative height in separate rows', () => {
  const html = render([
    { id_partido: 1, partido: 'FixtureA', ano: 2024, legenda: 5, nominais: 95 },
    { id_partido: 2, partido: 'FixtureB', ano: 2024, legenda: 5, nominais: 95 },
  ]);
  const paths = [...html.matchAll(/class="vl-trend " d=" M [\d.]+ ([\d.]+)"/g)].map((m) =>
    Number(m[1]),
  );
  assert.equal(paths.length, 2);
  assert.equal(paths[1] - paths[0], 78);
});
