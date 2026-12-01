import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { wealthInsights, rate, fmt, oneIn } from './wealthInsights.js';
import { CARGO_LABEL, axisChoices, isMunicipal, wealthQuery } from './wealthScope.js';

const AXES = {
  ano: { label: 'Ano', note: 'Se o padrão se repete em outras eleições, a mensagem ganha força.' },
  cargo: { label: 'Cargo', note: 'Em cargos majoritários o efeito pode ser maior ou menor.' },
  uf: { label: 'UF', note: 'O agregado do país pode esconder diferenças entre os estados.' },
};

const label = (axis, value) => {
  if (axis === 'cargo') return CARGO_LABEL[Number(value)] || value;
  if (axis === 'uf') return value || 'Todo o Brasil';
  return String(value);
};

function useSide(scope, enabled) {
  const [state, setState] = useState({ status: 'idle' });
  const query = wealthQuery(scope);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState({ status: 'loading' });
    request('/brasil/patrimonio?' + query, { signal: controller.signal, timeout: 90000 })
      .then((data) => {
        const insights = wealthInsights(data);
        if (!controller.signal.aborted)
          setState(insights ? { status: 'ready', insights } : { status: 'empty' });
      })
      .catch(() => !controller.signal.aborted && setState({ status: 'error' }));
    return () => controller.abort();
  }, [query, enabled]);
  return state;
}

function Side({ title, state }) {
  const ins = state.insights;
  return (
    <article className="vj-pano-card">
      <div className="vj-pano-card-top">
        <strong className="vj-office-pill">{title}</strong>
        {ins?.risk && <span className="vj-trend-pill is-up">{fmt(ins.risk.ratio)}× a chance</span>}
      </div>
      {state.status === 'idle' && <p className="vj-empty">Ainda não carregado.</p>}
      {state.status === 'loading' && (
        <p className="vj-status" role="status">
          <span className="vj-pulse" aria-hidden="true" /> Carregando…
        </p>
      )}
      {state.status === 'empty' && <p className="vj-empty">Sem dados suficientes neste recorte.</p>}
      {state.status === 'error' && (
        <p className="vj-status is-error" role="alert">
          Não foi possível carregar este recorte.
        </p>
      )}
      {ins && (
        <>
          <div className="vj-pano-rates">
            <div className="vj-rate-col is-old">
              <small>mais pobres</small>
              <strong>{fmt(rate(ins.poorest))}%</strong>
            </div>
            <span className="vj-rate-arrow" aria-hidden="true">
              →
            </span>
            <div className="vj-rate-col is-new">
              <small>mais ricos</small>
              <strong>{fmt(rate(ins.richest))}%</strong>
            </div>
          </div>
          <p className="vj-human-ratio">
            {oneIn(ins.poorest) && oneIn(ins.richest) ? (
              <>
                1 em cada <b>{oneIn(ins.poorest)}</b> contra 1 em cada <b>{oneIn(ins.richest)}</b>
              </>
            ) : (
              'Poucos eleitos para comparar'
            )}
          </p>
        </>
      )}
    </article>
  );
}

export default function WealthComparison({ scope, base, options }) {
  const [axis, setAxis] = useState('ano');
  const [load, setLoad] = useState(false);
  const [other, setOther] = useState('');
  const current = axis === 'uf' ? scope.uf || '' : String(scope[axis]);
  const choices = axisChoices(axis, scope, options).filter((value) => value !== current);
  const against = choices.includes(other) ? other : choices[0];
  const against2 = against === undefined ? null : axis === 'uf' ? against : Number(against);
  // O recorte atual já foi carregado; só o outro lado é buscado, e só sob pedido.
  const a = base ? { status: 'ready', insights: base } : { status: 'loading' };
  // Outra UF ou outro cargo não preservam o município escolhido.
  const sideScope = { ...scope, [axis]: against2 === null ? scope[axis] : against2 };
  if (axis === 'uf' || (axis === 'cargo' && !isMunicipal(sideScope.cargo))) sideScope.municipio = '';
  const b = useSide(
    sideScope,
    load && Boolean(base) && against2 !== null,
  );
  const ratioA = a.insights?.risk?.ratio;
  const ratioB = b.insights?.risk?.ratio;
  return (
    <section className="vj-block" id="wj-comparar">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">COMPARAR RECORTES</span>
          <h3>O padrão se repete?</h3>
        </div>
        <div className="vj-tabs" role="tablist" aria-label="Comparar por">
          {Object.entries(AXES).map(([key, item]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={axis === key}
              onClick={() => {
                setAxis(key);
                setOther('');
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>
      <p className="vj-hint wj-note">{AXES[axis].note}</p>
      {choices.length === 0 ? (
        <p className="vj-status">Não há outro recorte disponível para comparar por este eixo.</p>
      ) : (
        <>
          <div className="vj-uf-pills wj-against" role="radiogroup" aria-label="Comparar contra">
            <span className="vj-hint">Contra:</span>
            {choices.map((value) => (
              <button
                key={value || 'br'}
                type="button"
                role="radio"
                aria-checked={against === value}
                onClick={() => setOther(value)}
              >
                {label(axis, value)}
              </button>
            ))}
          </div>
          {!load && (
            <p className="vj-status">
              Carrega só o outro recorte, sem refazer o atual.
              <button type="button" onClick={() => setLoad(true)} disabled={!base}>
                Carregar comparação
              </button>
            </p>
          )}
          <div className="vj-pano-grid wj-pair">
            <Side title={label(axis, current)} state={a} />
            <Side title={label(axis, against)} state={b} />
          </div>
        </>
      )}
      {ratioA && ratioB && (
        <p className="vj-status" role="status">
          {ratioA > 1 === ratioB > 1 ? 'Nos dois recortes' : 'Os recortes divergem:'} o grupo mais
          rico tem {fmt(ratioA)}× e {fmt(ratioB)}× a chance do mais pobre. Comparação descritiva,
          sem efeito causal.
        </p>
      )}
    </section>
  );
}
