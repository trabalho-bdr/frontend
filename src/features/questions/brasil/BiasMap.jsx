import { memo, useEffect, useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { loadOrientation, biasMapKey } from './api.js';
import useQuery from './useQuery.js';
import useMunicipalShapes, { MAP_W as W, MAP_H as H } from './useMunicipalShapes.js';
import { AXES, pct } from './format.js';
import { Swatch } from './Parts.jsx';

const MIN_COVERAGE = 0.5;
// Divergente: vermelho (esquerda, −1) → neutro (0) → azul (direita, +1).
export const biasColor = scaleLinear()
  .domain([-1, 0, 1])
  .range(['#9f2f27', '#ece6da', '#284f91'])
  .clamp(true);

export const biasLabel = (v) =>
  v == null
    ? 'sem classificação suficiente'
    : v <= -0.6
      ? 'esquerda'
      : v <= -0.2
        ? 'centro-esquerda'
        : v < 0.2
          ? 'centro'
          : v < 0.6
            ? 'centro-direita'
            : 'direita';
const signed = (v) =>
  (v > 0 ? '+' : v < 0 ? '−' : '') +
  Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function BiasMap({ cargo, anos, scope, estados, onSelect }) {
  const [ano, setAno] = useState(anos[anos.length - 1]);
  useEffect(() => {
    if (!anos.includes(ano)) setAno(anos[anos.length - 1]);
  }, [anos.join(','), ano]);
  const result = useQuery(loadOrientation, biasMapKey({ cargo, ano, porte: scope.porte }));
  const [hover, setHover] = useState(null);

  // Códigos IBGE das UFs visíveis no recorte (os dois primeiros dígitos do município).
  const visibleUfs = useMemo(() => {
    const list = estados.filter(
      (e) => (!scope.regiao || e.regiao === scope.regiao) && (!scope.uf || e.uf === scope.uf),
    );
    return new Set(list.map((e) => String(e.codigo_ibge)));
  }, [estados, scope.regiao, scope.uf]);

  const { shapes, error: geoError } = useMunicipalShapes(visibleUfs);

  const values = useMemo(() => {
    const data = result.data;
    if (!data) return null;
    const index = new Map();
    data.ids.forEach((id, i) => index.set(id, i));
    return { data, index };
  }, [result.data]);

  const info = (id) => {
    const i = values?.index.get(id);
    if (i == null) return null;
    const d = values.data;
    return {
      id,
      nome: d.nomes[i],
      uf: d.ufs[i],
      indice: d.cobertura[i] >= MIN_COVERAGE ? d.indice[i] : null,
      cobertura: d.cobertura[i],
      participacao: Object.fromEntries(AXES.map((a) => [a.key, d.participacao[a.key][i]])),
    };
  };
  const hovered = hover && info(hover.id);

  return (
    <div className="qb-map">
      <div className="qb-map-bar">
        <label>
          Eleição
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {[...anos].reverse().map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <BiasLegend filtered={Boolean(scope.porte)} />
      </div>
      {geoError ? (
        <p className="qb-state">Não foi possível carregar a malha municipal do IBGE.</p>
      ) : result.error ? (
        <p className="qb-state">
          Não foi possível consultar o mapa.{' '}
          <button type="button" onClick={result.retry}>
            Tentar novamente
          </button>
        </p>
      ) : (
        <div className="qb-map-frame" aria-busy={!shapes || !values}>
          {(!shapes || !values) && <p className="qb-map-loading">Desenhando municípios…</p>}
          {shapes && (
            <svg
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={`Mapa do viés político por município, ${ano}. Vermelho indica votos em partidos de esquerda; azul, de direita.`}
              onMouseLeave={() => setHover(null)}
              onMouseMove={(e) => {
                const id = e.target.dataset?.id;
                if (!id) return setHover(null);
                const box = e.currentTarget.getBoundingClientRect();
                setHover({ id, x: e.clientX - box.left, y: e.clientY - box.top, w: box.width });
              }}
              onClick={(e) => {
                const id = e.target.dataset?.id;
                const d = id && info(id);
                if (d) onSelect({ uf: d.uf, municipio: id });
              }}
            >
              <Municipalities
                shapes={shapes.municipios}
                values={values}
                filtered={Boolean(scope.porte)}
              />
              <path
                d={shapes.borders}
                fill="none"
                stroke="#fffdf8"
                strokeWidth="1.2"
                pointerEvents="none"
              />
              {scope.municipio && (
                <path
                  d={shapes.municipios.find((m) => m.id === scope.municipio)?.d}
                  fill="none"
                  stroke="#2b2924"
                  strokeWidth="2"
                  pointerEvents="none"
                />
              )}
            </svg>
          )}
          {hovered && (
            <div
              className="qb-tooltip qb-map-tip"
              style={{
                left: Math.min(hover.x + 14, hover.w - 230),
                top: hover.y + 14,
              }}
            >
              <strong>
                {hovered.nome} ({hovered.uf})
              </strong>
              <p>
                {hovered.indice == null ? (
                  'Classificação insuficiente'
                ) : (
                  <>
                    Índice <b>{signed(hovered.indice)}</b> · {biasLabel(hovered.indice)}
                  </>
                )}
              </p>
              <ul>
                {AXES.map((a) =>
                  hovered.participacao[a.key] ? (
                    <li key={a.key}>
                      <Swatch item={a} /> {a.label} <b>{pct(hovered.participacao[a.key])}</b>
                    </li>
                  ) : null,
                )}
              </ul>
              <small>Clique para ver a série do município.</small>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Memorizado: o hover não redesenha os 5.570 caminhos.
const OUTSIDE = '#efe9dd';
const Municipalities = memo(function Municipalities({ shapes, values, filtered }) {
  return (
    <g>
      {shapes.map(({ id, d }) => {
        const i = values?.index.get(id);
        const data = values?.data;
        const ok = i != null && data.cobertura[i] >= MIN_COVERAGE && data.indice[i] != null;
        const fill = !values
          ? '#e4dccd'
          : ok
            ? biasColor(data.indice[i])
            : i == null && filtered
              ? OUTSIDE
              : 'url(#qb-hatch)';
        return <path key={id} data-id={id} d={d} fill={fill} stroke={fill} strokeWidth="0.3" />;
      })}
    </g>
  );
});

export function BiasLegend({ filtered = false }) {
  return (
    <div className="qb-bias-legend" aria-label="Escala: vermelho é esquerda, azul é direita">
      <div className="qb-bias-ramp" />
      <div className="qb-bias-ticks">
        <span>Esquerda −1</span>
        <span>Centro 0</span>
        <span>Direita +1</span>
      </div>
      <span className="qb-bias-na">
        <i className="qb-swatch is-hatch" /> Menos de 50% dos votos em partidos classificados
      </span>
      {filtered && (
        <span className="qb-bias-na">
          <i className="qb-swatch" style={{ background: OUTSIDE }} /> Fora do porte escolhido
        </span>
      )}
    </div>
  );
}
