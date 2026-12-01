import { memo, useEffect, useMemo, useState } from 'react';
import SearchSelect from '../catalog/SearchSelect.jsx';
import {
  loadOptions,
  loadOrientation,
  orientationKey,
  biasMapKey,
  sizeBiasKey,
} from '../features/questions/brasil/api.js';
import useQuery from '../features/questions/brasil/useQuery.js';
import useMunicipalShapes, { MAP_W, MAP_H } from '../features/questions/brasil/useMunicipalShapes.js';
import useStateShapes from '../features/questions/brasil/useStateShapes.js';
import { biasColor, biasLabel } from '../features/questions/brasil/BiasMap.jsx';
import { AXES, pct, num } from '../features/questions/brasil/format.js';
import {
  HatchDefs,
  Legend,
  Status,
  Block,
  Method,
  Swatch,
} from '../features/questions/brasil/Parts.jsx';
import { SizeBias } from './QuestionSevenShell.jsx';
import './question-brasil.css';

const MIN_COVERAGE = 0.5;
const OUTSIDE = '#efe9dd';
const WEIGHT = {
  ESQUERDA: -1,
  'CENTRO-ESQUERDA': -0.5,
  CENTRO: 0,
  'CENTRO-DIREITA': 0.5,
  DIREITA: 1,
};
const loadStates = (key, options) => loadOrientation(key, options);
const signed = (v) =>
  v == null
    ? '—'
    : (v > 0 ? '+' : v < 0 ? '−' : '') +
      Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Índice de viés a partir da divisão dos votos: média ponderada entre votos classificados.
function indexOf(shares) {
  let sum = 0,
    weight = 0;
  for (const [axis, w] of Object.entries(WEIGHT)) {
    sum += (shares[axis] || 0) * w;
    weight += shares[axis] || 0;
  }
  return weight >= MIN_COVERAGE ? sum / weight : null;
}

export default function PoliticalBiasPage() {
  const options = useQuery(loadOptions, 'opcoes');
  const [cargo, setCargo] = useState(11);
  const [ano, setAno] = useState(2024);
  const [porte, setPorte] = useState('');
  const [uf, setUf] = useState('');
  const [municipio, setMunicipio] = useState('');

  const cargos = (options.data?.cargos || []).filter((c) => c.anos_orientacao?.length);
  const anos = cargos.find((c) => c.id === cargo)?.anos_orientacao || [];
  useEffect(() => {
    if (anos.length && !anos.includes(ano)) setAno(anos[anos.length - 1]);
  }, [anos.join(','), ano]);
  const estados = options.data?.estados || [];
  const estado = estados.find((e) => e.uf === uf);
  const ready = !options.data || anos.includes(ano);

  const states = useQuery(
    loadStates,
    ready ? `/brasil/orientacao/estados?cargo=${cargo}&ano=${ano}${porte ? '&porte=' + porte : ''}` : '',
  );
  const towns = useQuery(loadOrientation, ready ? biasMapKey({ cargo, ano, porte }) : '');
  const place = useQuery(
    loadOrientation,
    orientationKey({ cargo, uf, municipio, porte: municipio ? '' : porte }),
  );
  const sizes = useQuery(loadOrientation, sizeBiasKey({ cargo, uf }));

  const goBrasil = () => {
    setUf('');
    setMunicipio('');
  };
  const pickState = (code) => {
    setUf(code);
    setMunicipio('');
  };
  const cargoName = cargos.find((c) => c.id === cargo)?.nome || '';
  const porteName = options.data?.portes?.find((p) => p.id === porte)?.nome;

  // Cor relativa: a referência é o Brasil (média dos estados pesada por votos classificados).
  // A fonte põe os grandes partidos em centro-esquerda, então quase tudo fica abaixo de zero;
  // comparar com o país mostra onde se vota mais à esquerda ou mais à direita.
  const scale = useMemo(() => {
    const list = (states.data?.estados || []).filter((r) => r.indice != null);
    let s = 0,
      w = 0;
    for (const r of list) {
      const weight = r.votos * r.cobertura;
      s += r.indice * weight;
      w += weight;
    }
    const ref = w ? s / w : 0;
    let devs;
    if (uf && towns.data) {
      const d = towns.data;
      devs = d.ids
        .map((_, i) => i)
        .filter((i) => d.ufs[i] === uf && d.cobertura[i] >= MIN_COVERAGE && d.indice[i] != null)
        .map((i) => Math.abs(d.indice[i] - ref))
        .sort((a, b) => a - b);
      devs = devs.length ? [devs[Math.floor(devs.length * 0.95)]] : [];
    } else devs = list.map((r) => Math.abs(r.indice - ref));
    const spread = Math.max(0.1, ...devs);
    return {
      ref,
      spread,
      color: (v) => biasColor(Math.max(-1, Math.min(1, (v - ref) / spread))),
      pos: (v) => 50 + Math.max(-1, Math.min(1, (v - ref) / spread)) * 50,
    };
  }, [states.data, towns.data, uf]);

  return (
    <div className="qb-shell">
      <HatchDefs />
      <header className="qb-head">
        <span>ARQUIVO DA DEMOCRACIA / VIÉS POLÍTICO</span>
        <h1>Viés político</h1>
        <p>
          Como a orientação político-partidária dos municípios e regiões varia ou se mantém ao longo
          do tempo? Clique em um estado para ver os municípios.
        </p>
      </header>

      <section className="qb-filters" aria-label="Filtros do mapa">
        <h2>Filtros</h2>
        <div>
          <label>
            Cargo
            <select value={cargo} onChange={(e) => setCargo(Number(e.target.value))}>
              {(cargos.length ? cargos : [{ id: cargo, nome: 'Carregando…' }]).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Eleição
            <select value={ano} onChange={(e) => setAno(Number(e.target.value))}>
              {(anos.length ? [...anos].reverse() : [ano]).map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Porte do município
            <select value={porte} onChange={(e) => setPorte(e.target.value)}>
              <option value="">Todos os portes</option>
              {(options.data?.portes || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select value={uf} onChange={(e) => pickState(e.target.value)}>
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

      <section className="qb-explorer" aria-label="Mapa interativo do viés político">
        <div className="qb-explorer-map">
          <nav className="qb-crumbs" aria-label="Nível do mapa">
            {uf ? (
              <>
                <button type="button" onClick={goBrasil}>
                  ← Brasil
                </button>
                <span>›</span>
                <strong>{estado?.nome}</strong>
              </>
            ) : (
              <strong>Brasil · por estado</strong>
            )}
            <small>
              {cargoName} · {ano}
              {porteName ? ' · ' + porteName.toLowerCase() : ''}
            </small>
          </nav>
          <RelativeLegend refValue={scale.ref} filtered={Boolean(porte) && Boolean(uf)} />
          {uf ? (
            <TownMap
              uf={uf}
              code={String(estado?.codigo_ibge || '')}
              result={towns}
              filtered={Boolean(porte)}
              selected={municipio}
              onSelect={setMunicipio}
              color={scale.color}
            />
          ) : (
            <StateMap result={states} estados={estados} onSelect={pickState} color={scale.color} />
          )}
        </div>

        <aside className="qb-explorer-panel" aria-live="polite">
          <PlacePanel
            result={place}
            title={
              municipio
                ? towns.data?.nomes[towns.data.ids.indexOf(municipio)] || 'Município'
                : estado?.nome || 'Brasil'
            }
            subtitle={municipio ? estado?.nome : uf ? 'Estado' : 'País'}
            ano={ano}
            onClear={municipio ? () => setMunicipio('') : null}
            scale={scale}
          />
          {uf ? (
            <TownRanking
              uf={uf}
              result={towns}
              selected={municipio}
              onSelect={setMunicipio}
              scale={scale}
            />
          ) : (
            <StateRanking result={states} estados={estados} onSelect={pickState} scale={scale} />
          )}
        </aside>
      </section>

      <Block
        kicker={`${cargoName} · ${estado?.nome || 'Brasil'} · por porte`}
        title="Cidades pequenas e grandes votam diferente?"
        lead="Índice de viés médio dos votos em cada porte de município, eleição a eleição. Mais para baixo, mais votos em partidos de esquerda; mais para cima, em partidos de direita."
      >
        <Status result={sizes} label="o viés por porte">
          {(data) => <SizeBias data={data} />}
        </Status>
      </Block>

      <Method
        items={[
          'Índice de viés: média dos votos (nominais + legenda, 1º turno de eleições ordinárias) pesada pelo eixo do partido — esquerda −1, centro-esquerda −0,5, centro 0, centro-direita +0,5, direita +1.',
          'Cores do mapa e do ranking: distância em relação ao Brasil no mesmo cargo e eleição. Vermelho = mais à esquerda que o país; azul = mais à direita. O número exibido é sempre o índice absoluto.',
          'Eixos vêm da tabela Orientacao_Partidaria da base (24 siglas atuais). A fonte situa MDB, PSD, PP, PSDB, UNIÃO e REPUBLICANOS em centro-esquerda, por isso quase todo o país aparece abaixo de zero: compare lugares e anos entre si, não com o zero.',
          'Áreas hachuradas: menos de 50% dos votos foram para partidos classificados (partidos extintos, fundidos ou fora da tabela), e o índice não seria confiável.',
          'Brasília não tem prefeito nem vereadores, e Fernando de Noronha (PE) não tem eleição municipal: nos cargos municipais esses dois ficam sem dado.',
          'Porte: população do Censo 2022 do IBGE. O eixo descreve o partido, não o eleitor.',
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
    const sigla = new Map(estados.map((e) => [String(e.codigo_ibge), e]));
    for (const row of result.data?.estados || []) {
      const e = estados.find((x) => x.uf === row.uf);
      if (e) map.set(String(e.codigo_ibge), { ...row, nome: e.nome });
    }
    for (const [code, e] of sigla) if (!map.has(code)) map.set(code, { uf: e.uf, nome: e.nome });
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
          aria-label="Mapa do viés político por estado. Clique em um estado para ver os municípios."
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
                aria-label={`${row?.nome || s.code}: índice ${signed(row?.indice)}`}
                onMouseMove={(e) => {
                  const box = e.currentTarget.ownerSVGElement.getBoundingClientRect();
                  setHover({
                    code: s.code,
                    x: e.clientX - box.left,
                    y: e.clientY - box.top,
                    w: box.width,
                  });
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
          <p>
            {info.indice == null ? (
              'Sem dado neste recorte'
            ) : (
              <>
                Índice <b>{signed(info.indice)}</b> · {biasLabel(info.indice)}
              </>
            )}
          </p>
          {info.municipios != null && <small>{num(info.municipios)} municípios · clique para abrir</small>}
        </div>
      )}
    </div>
  );
}

/* ---------- Mapa dos municípios de um estado ---------- */
function TownMap({ uf, code, result, filtered, selected, onSelect, color }) {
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
  return (
    <div className="qb-map-frame" aria-busy={!shapes || !values}>
      {(!shapes || !values) && <p className="qb-map-loading">Desenhando municípios…</p>}
      {shapes && (
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          role="img"
          aria-label={`Mapa do viés político nos municípios de ${uf}. Clique em um município para ver a série.`}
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
          <TownShapes shapes={shapes.municipios} values={values} filtered={filtered} color={color} />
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
            <p>{filtered ? 'Fora do porte escolhido' : 'Sem votos registrados'}</p>
          ) : (
            <>
              <strong>{d.nomes[i]}</strong>
              <p>
                {d.cobertura[i] >= MIN_COVERAGE && d.indice[i] != null ? (
                  <>
                    Índice <b>{signed(d.indice[i])}</b> · {biasLabel(d.indice[i])}
                  </>
                ) : (
                  'Classificação insuficiente'
                )}
              </p>
              <ul>
                {AXES.map((a) =>
                  d.participacao[a.key][i] ? (
                    <li key={a.key}>
                      <Swatch item={a} /> {a.label} <b>{pct(d.participacao[a.key][i])}</b>
                    </li>
                  ) : null,
                )}
              </ul>
              <small>Clique para ver a série do município.</small>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const TownShapes = memo(function TownShapes({ shapes, values, filtered, color }) {
  return (
    <g>
      {shapes.map(({ id, d }) => {
        const i = values?.index.get(id);
        const data = values?.data;
        const ok = i != null && data.cobertura[i] >= MIN_COVERAGE && data.indice[i] != null;
        const fill = !values
          ? '#e4dccd'
          : ok
            ? color(data.indice[i])
            : i == null && filtered
              ? OUTSIDE
              : 'url(#qb-hatch)';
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

/* ---------- Painel lateral ---------- */
function PlacePanel({ result, title, subtitle, ano, onClear, scale }) {
  return (
    <section className="qb-panel-card">
      <header>
        <small>{subtitle}</small>
        <h2>{title}</h2>
        {onClear && (
          <button type="button" className="qb-link" onClick={onClear}>
            Voltar ao estado
          </button>
        )}
      </header>
      <Status result={result} label="este lugar">
        {(data) => {
          const serie = data.serie.map((s) => ({ ano: s.ano, indice: indexOf(s.participacao), s }));
          const atual = serie.find((s) => s.ano === ano) || serie[serie.length - 1];
          if (!atual) return <p className="qb-state">Sem votos registrados.</p>;
          const valid = serie.filter((s) => s.indice != null);
          const first = valid[0];
          return (
            <>
              <div className="qb-index">
                <strong>{signed(atual.indice)}</strong>
                <span>{atual.indice == null ? 'classificação insuficiente' : biasLabel(atual.indice)}</span>
                <small>em {atual.ano}</small>
              </div>
              <div className="qb-index-scale" aria-hidden="true">
                <i />
                {atual.indice != null && (
                  <b style={{ left: ((atual.indice + 1) / 2) * 100 + '%' }} />
                )}
                <span>Esquerda</span>
                <span>Direita</span>
              </div>
              <h3>Divisão dos votos</h3>
              <div
                className="qb-stack"
                role="img"
                aria-label={AXES.map(
                  (a) => `${a.label} ${pct(atual.s.participacao[a.key] || 0)}`,
                ).join(', ')}
              >
                {AXES.map((a) => {
                  const v = atual.s.participacao[a.key] || 0;
                  return v > 0 ? (
                    <i
                      key={a.key}
                      className={a.key === 'SEM CLASSIFICACAO' ? 'is-hatch' : ''}
                      style={{
                        width: v * 100 + '%',
                        background: a.key === 'SEM CLASSIFICACAO' ? undefined : a.color,
                        color: ['ESQUERDA', 'DIREITA', 'CENTRO-DIREITA'].includes(a.key)
                          ? '#fffdf8'
                          : '#2b2924',
                      }}
                      title={`${a.label}: ${pct(v)}`}
                    >
                      {v >= 0.14 && pct(v)}
                    </i>
                  ) : null;
                })}
              </div>
              <Legend items={AXES} />
              <h3>Ao longo do tempo</h3>
              <Spark serie={serie} ano={atual.ano} scale={scale} />
              {first && valid.length > 1 && (
                <p className="qb-note">
                  De {signed(first.indice)} em {first.ano} para{' '}
                  {signed(valid[valid.length - 1].indice)} em {valid[valid.length - 1].ano}
                  {(() => {
                    const delta = valid[valid.length - 1].indice - first.indice;
                    return Math.abs(delta) < 0.05
                      ? ' — praticamente estável.'
                      : delta > 0
                        ? ' — movimento para a direita.'
                        : ' — movimento para a esquerda.';
                  })()}
                </p>
              )}
            </>
          );
        }}
      </Status>
    </section>
  );
}

function Spark({ serie, ano, scale }) {
  const W = 300,
    H = 96,
    pad = 14;
  const pts = serie.filter((s) => s.indice != null);
  // Escala vertical ajustada à série (inclui a referência do Brasil), para a variação aparecer.
  const vals = [...pts.map((s) => s.indice), scale.ref];
  const mid = (Math.max(...vals) + Math.min(...vals)) / 2;
  const half = Math.max(0.08, (Math.max(...vals) - Math.min(...vals)) / 2 + 0.03);
  const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, serie.length - 1);
  const y = (v) => H / 2 - ((v - mid) / half) * (H / 2 - pad);
  const line = serie
    .map((s, i) => (s.indice == null ? null : `${x(i)},${y(s.indice)}`))
    .filter(Boolean)
    .join(' ');
  return (
    <svg
      viewBox={`0 0 ${W} ${H + 18}`}
      className="qb-spark"
      role="img"
      aria-label={`Índice de viés por eleição: ${pts.map((s) => `${s.ano} ${signed(s.indice)}`).join(', ')}`}
    >
      <line
        x1={pad}
        x2={W - pad}
        y1={y(scale.ref)}
        y2={y(scale.ref)}
        stroke="#988e7b"
        strokeDasharray="3 3"
      />
      <text x={W - pad} y={y(scale.ref) - 4} textAnchor="end" fontSize="10" fill="#70634e">
        Brasil em {ano} ({signed(scale.ref)})
      </text>
      <polyline points={line} fill="none" stroke="#70634e" strokeWidth="2" />
      {serie.map((s, i) =>
        s.indice == null ? null : (
          <g key={s.ano}>
            <circle
              cx={x(i)}
              cy={y(s.indice)}
              r={s.ano === ano ? 6 : 4.5}
              fill={scale.color(s.indice)}
              stroke={s.ano === ano ? '#2b2924' : '#fffdf8'}
              strokeWidth="2"
            >
              <title>
                {s.ano}: {signed(s.indice)}
              </title>
            </circle>
          </g>
        ),
      )}
      {serie.map((s, i) => (
        <text key={'l' + s.ano} x={x(i)} y={H + 14} textAnchor="middle" fontSize="10" fill="#70634e">
          {String(s.ano).slice(2)}
        </text>
      ))}
    </svg>
  );
}

/* ---------- Rankings ---------- */
function RankRow({ label, value, onClick, active, sub, scale }) {
  return (
    <li className={active ? 'is-active' : ''}>
      <button type="button" onClick={onClick}>
        <span>{label}</span>
        <span className="qb-rank-track" aria-hidden="true">
          <i />
          {value != null && (
            <b
              style={{
                left: scale.pos(value) + '%',
                background: scale.color(value),
              }}
            />
          )}
        </span>
        <em>{signed(value)}</em>
      </button>
      {sub && <small>{sub}</small>}
    </li>
  );
}

function StateRanking({ result, estados, onSelect, scale }) {
  return (
    <section className="qb-panel-card">
      <header>
        <small>Do mais à esquerda ao mais à direita</small>
        <h2>Estados</h2>
      </header>
      <Status result={result} label="os estados">
        {(data) => (
          <ol className="qb-rank">
            {data.estados
              .filter((r) => r.indice != null)
              .map((r) => (
                <RankRow
                  key={r.uf}
                  label={estados.find((e) => e.uf === r.uf)?.nome || r.uf}
                  value={r.indice}
                  onClick={() => onSelect(r.uf)}
                  scale={scale}
                />
              ))}
          </ol>
        )}
      </Status>
    </section>
  );
}

function TownRanking({ uf, result, selected, onSelect, scale }) {
  const towns = useMemo(() => {
    const d = result.data;
    if (!d) return [];
    return d.ids
      .map((id, i) => ({
        id,
        nome: d.nomes[i],
        uf: d.ufs[i],
        indice: d.cobertura[i] >= MIN_COVERAGE ? d.indice[i] : null,
      }))
      .filter((t) => t.uf === uf);
  }, [result.data, uf]);
  const ranked = towns.filter((t) => t.indice != null).sort((a, b) => a.indice - b.indice);
  const left = ranked.slice(0, 5),
    right = ranked.slice(-5).reverse();
  return (
    <section className="qb-panel-card">
      <header>
        <small>{num(towns.length)} municípios</small>
        <h2>Buscar e comparar</h2>
      </header>
      <div className="qb-search">
        <SearchSelect
          label="Município"
          value={selected}
          options={[
            { value: '', label: 'Todos os municípios' },
            ...[...towns]
              .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
              .map((t) => ({ value: t.id, label: t.nome })),
          ]}
          onChange={onSelect}
          showResultCount
        />
      </div>
      {ranked.length > 0 && (
        <>
          <h3>Mais à esquerda</h3>
          <ol className="qb-rank">
            {left.map((t) => (
              <RankRow
                key={t.id}
                label={t.nome}
                value={t.indice}
                active={t.id === selected}
                onClick={() => onSelect(t.id)}
                scale={scale}
              />
            ))}
          </ol>
          <h3>Mais à direita</h3>
          <ol className="qb-rank">
            {right.map((t) => (
              <RankRow
                key={t.id}
                label={t.nome}
                value={t.indice}
                active={t.id === selected}
                onClick={() => onSelect(t.id)}
                scale={scale}
              />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function RelativeLegend({ refValue, filtered }) {
  return (
    <div
      className="qb-bias-legend"
      aria-label="Escala: vermelho é mais à esquerda que o Brasil, azul é mais à direita"
    >
      <div className="qb-bias-ramp" />
      <div className="qb-bias-ticks">
        <span>Mais à esquerda</span>
        <span>Brasil ({signed(refValue)})</span>
        <span>Mais à direita</span>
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
