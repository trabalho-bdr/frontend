import { memo, useEffect, useMemo, useState } from 'react';
import {
  loadOptions,
  loadOrientation,
  orientationKey,
  biasMapKey,
} from '../features/questions/brasil/api.js';
import useQuery from '../features/questions/brasil/useQuery.js';
import useMunicipalShapes, { MAP_W, MAP_H } from '../features/questions/brasil/useMunicipalShapes.js';
import useStateShapes from '../features/questions/brasil/useStateShapes.js';
import { biasColor } from '../features/questions/brasil/BiasMap.jsx';
import { AXES, pct } from '../features/questions/brasil/format.js';
import { yearsOf, cargosOf, fitYearCargo } from '../features/questions/brasil/scope.js';
import { HatchDefs, Legend, Status, Method } from '../features/questions/brasil/Parts.jsx';
import './question-brasil.css';

const MIN_COVERAGE = 0.5;
const WEIGHT = {
  ESQUERDA: -1,
  'CENTRO-ESQUERDA': -0.5,
  CENTRO: 0,
  'CENTRO-DIREITA': 0.5,
  DIREITA: 1,
};
const LEFT = ['ESQUERDA', 'CENTRO-ESQUERDA'];
const RIGHT = ['CENTRO-DIREITA', 'DIREITA'];
const sum = (shares, keys) => keys.reduce((s, k) => s + (shares?.[k] || 0), 0);

// Índice de viés (−1 esquerda … +1 direita) entre os votos classificados.
function indexOf(shares) {
  let s = 0,
    w = 0;
  for (const [axis, weight] of Object.entries(WEIGHT)) {
    s += (shares[axis] || 0) * weight;
    w += shares[axis] || 0;
  }
  return w >= MIN_COVERAGE ? s / w : null;
}

export default function PoliticalBiasPage() {
  const options = useQuery(loadOptions, 'opcoes');
  const [cargo, setCargo] = useState(11);
  const [ano, setAno] = useState(2024);
  const [uf, setUfRaw] = useState('');
  const [municipio, setMunicipio] = useState('');
  const setUf = (code) => {
    setUfRaw(code);
    setMunicipio('');
  };

  const cargos = (options.data?.cargos || []).filter((c) => c.anos_orientacao?.length);
  // Ordem dos filtros: eleição → cargo. O cargo só oferece o que foi disputado naquele ano.
  const anos = yearsOf(cargos, 'anos_orientacao');
  const cargosAno = cargosOf(cargos, 'anos_orientacao', ano);
  const fitted = cargos.length ? fitYearCargo(cargos, 'anos_orientacao', ano, cargo) : { ano, cargo };
  const ready = !options.data || (fitted.ano === ano && fitted.cargo === cargo);
  useEffect(() => {
    if (ready) return;
    setAno(fitted.ano);
    setCargo(fitted.cargo);
  }, [ready, fitted.ano, fitted.cargo]);
  const pickYear = (value) => {
    const next = fitYearCargo(cargos, 'anos_orientacao', value, cargo);
    setAno(next.ano);
    setCargo(next.cargo);
  };
  const reset = () => {
    const next = fitYearCargo(cargos, 'anos_orientacao', 2024, 11);
    setAno(next.ano);
    setCargo(next.cargo);
    setUf('');
  };

  const estados = options.data?.estados || [];
  const estado = estados.find((e) => e.uf === uf);
  const cargoName = cargos.find((c) => c.id === cargo)?.nome || '';

  const states = useQuery(
    loadOrientation,
    ready ? `/brasil/orientacao/estados?cargo=${cargo}&ano=${ano}` : '',
  );
  const towns = useQuery(loadOrientation, ready && uf ? biasMapKey({ cargo, ano }) : '');
  const place = useQuery(loadOrientation, orientationKey({ cargo, uf, municipio }));
  const townName = municipio && towns.data?.nomes[towns.data.ids.indexOf(municipio)];

  // Cor relativa ao Brasil: vermelho = vota mais à esquerda que o país; azul = mais à direita.
  const scale = useMemo(() => {
    const list = (states.data?.estados || []).filter((r) => r.indice != null);
    let s = 0,
      w = 0;
    for (const r of list) {
      s += r.indice * r.votos * r.cobertura;
      w += r.votos * r.cobertura;
    }
    const ref = w ? s / w : 0;
    let devs = list.map((r) => Math.abs(r.indice - ref));
    if (uf && towns.data) {
      // Nos municípios, a escala usa o percentil 95 da distância ao Brasil (evita extremos isolados).
      const d = towns.data;
      const all = d.ids
        .map((_, i) => i)
        .filter((i) => d.ufs[i] === uf && d.cobertura[i] >= MIN_COVERAGE && d.indice[i] != null)
        .map((i) => Math.abs(d.indice[i] - ref))
        .sort((a, b) => a - b);
      devs = all.length ? [all[Math.floor(all.length * 0.95)]] : [];
    }
    const spread = Math.max(0.1, ...devs);
    return { ref, color: (v) => biasColor(Math.max(-1, Math.min(1, (v - ref) / spread))) };
  }, [states.data, towns.data, uf]);

  return (
    <div className="qb-shell">
      <HatchDefs />
      <header className="qb-head">
        <span>ARQUIVO DA DEMOCRACIA / VIÉS POLÍTICO</span>
        <h1>Viés político</h1>
        <p>
          Para que lado vota cada estado? Escolha a eleição e o cargo e clique em um estado no mapa
          para ver como os votos se dividiram entre esquerda, centro e direita.
        </p>
      </header>

      <section className="qb-filters" aria-label="Filtros do mapa">
        <div className="qb-filters-head">
          <h2>Filtros</h2>
          <button type="button" className="qb-link" onClick={reset}>
            Limpar filtros
          </button>
        </div>
        <div>
          <label>
            Eleição
            <select value={ano} onChange={(e) => pickYear(Number(e.target.value))}>
              {(anos.length ? anos : [ano]).map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Cargo
            <select value={cargo} onChange={(e) => setCargo(Number(e.target.value))}>
              {(cargosAno.length ? cargosAno : [{ id: cargo, nome: 'Carregando…' }]).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select value={uf} onChange={(e) => setUf(e.target.value)}>
              <option value="">Brasil inteiro</option>
              {estados.map((e) => (
                <option key={e.uf} value={e.uf}>
                  {e.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="qb-explorer" aria-label="Mapa do viés político por estado">
        <div className="qb-explorer-map">
          <nav className="qb-crumbs" aria-label="Nível do mapa">
            {uf ? (
              <>
                <button type="button" onClick={() => setUf('')}>
                  ← Brasil
                </button>
                <span>›</span>
                <strong>{estado?.nome}</strong>
              </>
            ) : (
              <strong>Brasil · por estado</strong>
            )}
            <small>
              {cargoName} · {ano} · clique {uf ? 'em um município' : 'em um estado'}
            </small>
          </nav>
          <MapLegend />
          {uf ? (
            <TownMap
              uf={uf}
              code={String(estado?.codigo_ibge || '')}
              result={towns}
              selected={municipio}
              onSelect={setMunicipio}
              color={scale.color}
            />
          ) : (
            <StateMap result={states} estados={estados} onSelect={setUf} color={scale.color} />
          )}
        </div>

        <aside className="qb-explorer-panel" aria-live="polite">
          <PlacePanel
            result={place}
            name={townName || estado?.nome || 'Brasil'}
            level={municipio ? 'Município' : uf ? 'Estado' : 'País'}
            compare={Boolean(uf)}
            ano={ano}
            cargoName={cargoName}
            refValue={scale.ref}
            back={
              municipio
                ? ['← Voltar ao estado', () => setMunicipio('')]
                : uf
                  ? ['← Ver Brasil', () => setUf('')]
                  : null
            }
            onPickYear={pickYear}
          />
        </aside>
      </section>

      <Method
        items={[
          'Votos nominais + legenda do 1º turno de eleições ordinárias, agrupados pelo eixo do partido (tabela Orientacao_Partidaria da base, 24 siglas atuais).',
          'Cor do mapa: comparação com o Brasil no mesmo cargo e eleição. Vermelho = o lugar votou mais à esquerda que o país; azul = mais à direita. Clique em um estado para ver os municípios.',
          'A fonte situa MDB, PSD, PP, PSDB, UNIÃO e REPUBLICANOS em centro-esquerda; por isso compare estados e anos entre si.',
          '"Sem classificação": partidos extintos, fundidos ou fora da tabela. Áreas hachuradas no mapa têm menos de 50% dos votos classificados.',
          'Brasília não tem prefeito nem vereadores, e Fernando de Noronha (PE) não tem eleição municipal: nos cargos municipais ficam sem dado.',
          'O eixo descreve o partido, não o eleitor.',
        ]}
      />
    </div>
  );
}

/* ---------- Mapa do Brasil por estado ---------- */
function StateMap({ result, estados, onSelect, color }) {
  const { shapes, error } = useStateShapes();
  const [hover, setHover] = useState(null);
  const byCode = useMemo(() => {
    const map = new Map();
    for (const e of estados) {
      const row = result.data?.estados.find((r) => r.uf === e.uf);
      map.set(String(e.codigo_ibge), { uf: e.uf, nome: e.nome, ...row });
    }
    return map;
  }, [result.data, estados]);

  if (error || result.error)
    return (
      <p className="qb-state">
        Não foi possível carregar o mapa.{' '}
        {result.error && (
          <button type="button" onClick={result.retry}>
            Tentar novamente
          </button>
        )}
      </p>
    );
  const info = hover && byCode.get(hover.code);
  return (
    <div className="qb-map-frame" aria-busy={!shapes || !result.data}>
      {(!shapes || !result.data) && <p className="qb-map-loading">Desenhando estados…</p>}
      {shapes && (
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          role="img"
          aria-label="Mapa do viés político por estado. Clique em um estado para ver os votos."
          onMouseLeave={() => setHover(null)}
        >
          {shapes.map((s) => {
            const row = byCode.get(s.code);
            const ok = row?.indice != null && row.cobertura >= MIN_COVERAGE;
            const fill = !result.data ? '#e4dccd' : ok ? color(row.indice) : 'url(#qb-hatch)';
            return (
              <path
                key={s.code}
                d={s.d}
                fill={fill}
                stroke="#fffdf8"
                strokeWidth="1.2"
                className="qb-state-shape"
                tabIndex={0}
                role="button"
                aria-label={`${row?.nome || s.code}: ver votos`}
                onMouseMove={(e) => {
                  const box = e.currentTarget.ownerSVGElement.getBoundingClientRect();
                  setHover({ code: s.code, x: e.clientX - box.left, y: e.clientY - box.top, w: box.width });
                }}
                onClick={() => row && onSelect(row.uf)}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && row) {
                    e.preventDefault();
                    onSelect(row.uf);
                  }
                }}
              />
            );
          })}
          {shapes.map((s) => {
            const row = byCode.get(s.code);
            return row ? (
              <text
                key={'t' + s.code}
                x={s.center[0]}
                y={s.center[1]}
                className="qb-state-label"
                pointerEvents="none"
              >
                {row.uf}
              </text>
            ) : null;
          })}
        </svg>
      )}
      {info && (
        <div
          className="qb-tooltip qb-map-tip"
          style={{ left: Math.min(hover.x + 14, hover.w - 230), top: hover.y + 14 }}
        >
          <strong>{info.nome}</strong>
          {info.participacao ? (
            <p>
              Esquerda <b>{pct(sum(info.participacao, LEFT))}</b> · Direita{' '}
              <b>{pct(sum(info.participacao, RIGHT))}</b>
            </p>
          ) : (
            <p>Sem dado neste recorte</p>
          )}
          <small>Clique para ver os municípios</small>
        </div>
      )}
    </div>
  );
}

/* ---------- Mapa dos municípios de um estado ---------- */
function TownMap({ uf, code, result, selected, onSelect, color }) {
  const visible = useMemo(() => (code ? new Set([code]) : new Set()), [code]);
  const { shapes, error } = useMunicipalShapes(visible);
  const [hover, setHover] = useState(null);
  const values = useMemo(() => {
    if (!result.data) return null;
    const index = new Map();
    result.data.ids.forEach((id, i) => index.set(id, i));
    return { data: result.data, index };
  }, [result.data]);

  if (error || result.error)
    return (
      <p className="qb-state">
        Não foi possível carregar o mapa.{' '}
        {result.error && (
          <button type="button" onClick={result.retry}>
            Tentar novamente
          </button>
        )}
      </p>
    );
  const i = hover && values?.index.get(hover.id);
  const d = values?.data;
  const shares =
    i == null ? null : Object.fromEntries(AXES.map((a) => [a.key, d.participacao[a.key]?.[i] || 0]));
  return (
    <div className="qb-map-frame" aria-busy={!shapes || !values}>
      {(!shapes || !values) && <p className="qb-map-loading">Desenhando municípios…</p>}
      {shapes && (
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          role="img"
          aria-label={`Mapa do viés político nos municípios de ${uf}. Clique em um município para ver o gráfico.`}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const id = e.target.dataset?.id;
            if (!id) return setHover(null);
            const box = e.currentTarget.getBoundingClientRect();
            setHover({ id, x: e.clientX - box.left, y: e.clientY - box.top, w: box.width });
          }}
          onClick={(e) => {
            const id = e.target.dataset?.id;
            if (id && values?.index.has(id)) onSelect(id === selected ? '' : id);
          }}
        >
          <TownShapes shapes={shapes.municipios} values={values} color={color} />
          <path d={shapes.borders} fill="none" stroke="#fffdf8" strokeWidth="1.2" pointerEvents="none" />
          {selected && (
            <path
              d={shapes.municipios.find((m) => m.id === selected)?.d}
              fill="none"
              stroke="#2b2924"
              strokeWidth="2.5"
              pointerEvents="none"
            />
          )}
        </svg>
      )}
      {hover && (
        <div
          className="qb-tooltip qb-map-tip"
          style={{ left: Math.min(hover.x + 14, hover.w - 230), top: hover.y + 14 }}
        >
          {i == null ? (
            <p>Sem votos registrados</p>
          ) : (
            <>
              <strong>{d.nomes[i]}</strong>
              <p>
                Esquerda <b>{pct(sum(shares, LEFT))}</b> · Direita <b>{pct(sum(shares, RIGHT))}</b>
              </p>
              <small>Clique para ver o gráfico</small>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const TownShapes = memo(function TownShapes({ shapes, values, color }) {
  return (
    <g>
      {shapes.map(({ id, d }) => {
        const i = values?.index.get(id);
        const data = values?.data;
        const ok = i != null && data.cobertura[i] >= MIN_COVERAGE && data.indice[i] != null;
        const fill = !values ? '#e4dccd' : ok ? color(data.indice[i]) : 'url(#qb-hatch)';
        return (
          <path
            key={id}
            data-id={id}
            d={d}
            fill={fill}
            stroke="#fffdf8"
            strokeWidth="0.4"
            className="qb-town-shape"
          />
        );
      })}
    </g>
  );
});

/* ---------- Painel com os gráficos do lugar escolhido ---------- */
function PlacePanel({ result, name, level, compare, ano, cargoName, refValue, back, onPickYear }) {
  return (
    <section className="qb-panel-card">
      <header>
        <small>
          {level} · {cargoName} {ano}
        </small>
        <h2>{name}</h2>
        {back && (
          <button type="button" className="qb-link" onClick={back[1]}>
            {back[0]}
          </button>
        )}
      </header>
      <Status result={result} label="este lugar">
        {(data) => {
          const atual = data.serie.find((s) => s.ano === ano);
          if (!atual) return <p className="qb-state">Sem votos registrados nesta eleição.</p>;
          const shares = atual.participacao;
          const left = sum(shares, LEFT),
            right = sum(shares, RIGHT);
          const idx = indexOf(shares);
          const diff = idx == null || !compare ? null : idx - refValue;
          return (
            <>
              <div className="qb-sides">
                <div>
                  <strong style={{ color: '#9f2f27' }}>{pct(left)}</strong>
                  <span>esquerda e centro-esquerda</span>
                </div>
                <div>
                  <strong style={{ color: '#284f91' }}>{pct(right)}</strong>
                  <span>centro-direita e direita</span>
                </div>
              </div>
              {diff != null && (
                <p className="qb-note">
                  {Math.abs(diff) < 0.03
                    ? 'Vota parecido com a média do Brasil.'
                    : diff < 0
                      ? 'Vota mais à esquerda que a média do Brasil.'
                      : 'Vota mais à direita que a média do Brasil.'}
                </p>
              )}

              <h3>Votos por orientação</h3>
              <AxisBars shares={shares} />

              <h3>Eleição a eleição · esquerda × direita</h3>
              <YearStacks serie={data.serie} ano={ano} onPick={onPickYear} />
              <Legend items={AXES} />
            </>
          );
        }}
      </Status>
    </section>
  );
}

function AxisBars({ shares }) {
  const max = Math.max(...AXES.map((a) => shares[a.key] || 0), 0.01);
  return (
    <ul className="qb-axis-bars">
      {AXES.map((a) => {
        const v = shares[a.key] || 0;
        const hatch = a.key === 'SEM CLASSIFICACAO';
        return (
          <li key={a.key}>
            <span>{a.label}</span>
            <span className="qb-axis-track" aria-hidden="true">
              <i
                className={hatch ? 'is-hatch' : ''}
                style={{ width: (v / max) * 100 + '%', background: hatch ? undefined : a.color }}
              />
            </span>
            <b>{pct(v)}</b>
          </li>
        );
      })}
    </ul>
  );
}

function YearStacks({ serie, ano, onPick }) {
  return (
    <ol className="qb-years">
      {serie.map((s) => (
        <li key={s.ano} className={s.ano === ano ? 'is-active' : ''}>
          <button
            type="button"
            onClick={() => onPick(s.ano)}
            title={AXES.map((a) => `${a.label}: ${pct(s.participacao[a.key] || 0)}`).join('\n')}
          >
            <span>{s.ano}</span>
            <span className="qb-stack" aria-hidden="true">
              {AXES.map((a) => {
                const v = s.participacao[a.key] || 0;
                const hatch = a.key === 'SEM CLASSIFICACAO';
                return v > 0 ? (
                  <i
                    key={a.key}
                    className={hatch ? 'is-hatch' : ''}
                    style={{ width: v * 100 + '%', background: hatch ? undefined : a.color }}
                  />
                ) : null;
              })}
            </span>
            <em>
              {pct(sum(s.participacao, LEFT))} × {pct(sum(s.participacao, RIGHT))}
            </em>
          </button>
        </li>
      ))}
    </ol>
  );
}

function MapLegend() {
  return (
    <div className="qb-bias-legend" aria-label="Escala: vermelho é mais à esquerda que o Brasil, azul é mais à direita">
      <div className="qb-bias-ramp" />
      <div className="qb-bias-ticks">
        <span>Mais à esquerda que o Brasil</span>
        <span>Média do Brasil</span>
        <span>Mais à direita</span>
      </div>
      <span className="qb-bias-na">
        <i className="qb-swatch is-hatch" /> Poucos votos em partidos classificados
      </span>
    </div>
  );
}
