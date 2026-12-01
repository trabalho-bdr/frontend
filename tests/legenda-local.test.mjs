import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLegendaScope } from '../src/data/legendaLocal.js';
import { hemicycleLayout } from '../src/data/legendaRelato.js';

const catalog = {
  cargos: [{id: 6, anos: [2026,2022,2002]}, {id: 8, anos: [2026]}, {id: 13, anos: [2024,2020]}, {id: 2, anos: []}],
  eleicoes: [{cargo:6,ano:2026,uf:'SP'}, {cargo:6,ano:2002,uf:'SP'}, {cargo:8,ano:2026,uf:'DF'}, {cargo:13,ano:2024,uf:'SP'}],
};

test('filters retain all observed years and adjust dependent cargo/year/UF values', () => {
  assert.equal(normalizeLegendaScope(catalog).ano, '2026');
  const historical = normalizeLegendaScope(catalog, {cargo:6,ano:2002,uf:'SP',municipio:'3550308',partido:'13-PT'});
  assert.equal(historical.ano,'2002');
  assert.equal(historical.partido,'13-PT');
  assert.equal(historical.municipio,'3550308');
  const district = normalizeLegendaScope(catalog, {cargo:8,ano:2024,uf:'SP',municipio:'3550308'});
  assert.equal(district.ano,'2026');
  assert.equal(district.uf,'');
  assert.equal(district.municipio,'');
  assert.notEqual(normalizeLegendaScope(catalog,{cargo:2}).cargo,'2');
});

test('national plenary retains all 1059 seats without overlapping their circles', () => {
  const {points,dotRadius} = hemicycleLayout(Array.from({length:1059},(_,i)=>({id:String(i)})));
  assert.equal(points.length,1059);
  for (let i=0;i<points.length;i++) {
    assert.ok(points[i].x>=0 && points[i].x<=600 && points[i].y>=0 && points[i].y<=315);
    for (let j=i+1;j<points.length;j++) {
      assert.ok(Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y)>=2*dotRadius);
    }
  }
});
