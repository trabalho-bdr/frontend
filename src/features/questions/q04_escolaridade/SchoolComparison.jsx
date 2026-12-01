import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { schoolAxisChoices, schoolQuery, CARGOS } from './schoolScope.js';
import { schoolInsights, fmt, oneIn } from './schoolInsights.js';

const AXES = {
  ano: { label: 'Ano', note: 'O descompasso era maior ou menor em outras eleições?' },
  cargo: { label: 'Cargo', note: 'Prefeito e vereador têm perfis de candidato diferentes.' },
  uf: { label: 'UF', note: 'O fosso é maior onde o eleitorado estudou menos?' },
};

const label = (axis, value) => {
  if (axis === 'cargo') return CARGOS[Number(value)] || value;
  if (axis === 'uf') return value || 'Todo o Brasil';
  return String(value);
};

function useSide(scope, enabled) {
  const [state, setState] = useState({ status: 'idle' });
  const query = schoolQuery(scope);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState({ status: 'loading' });
    request('/brasil/escolaridade?' + query, { signal: controller.signal, timeout: 90000 })
      .then((data) => {
        const insights = schoolInsights(data);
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
        {ins?.superior.razao != null && (
          <span className="vj-trend-pill is-up">{fmt(ins.superior.razao)}× o diploma</span>
        )}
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
              <small>eleitores com diploma</small>
              <strong>{fmt(ins.superior.pct_eleitores)}%</strong>
            </div>
            <span className="vj-rate-arrow" aria-hidden="true">
              →
            </span>
            <div className="vj-rate-col is-new">
              <small>candidatos</small>
              <strong>{fmt(ins.superior.pct_candidatos)}%</strong>
            </div>
          </div>
          <p className="vj-human-ratio">
            1 em cada <b>{oneIn(ins.superior.pct_eleitores) ?? '—'}</b> eleitores contra 1 em cada{' '}
            <b>{oneIn(ins.superior.pct_candidatos) ?? '—'}</b> candidatos
          </p>
        </>
      )}
    </article>
  );
}

export default function SchoolComparison({ scope, base, options }) {
  const [axis, setAxis] = useState('ano');
  const [load, setLoad] = useState(false);
  const [other, setOther] = useState('');
  const current = axis === 'uf' ? scope.uf || '' : String(scope[axis]);
  const choices = schoolAxisChoices(axis, scope, options).filter((value) => value !== current);
  const against = choices.includes(other) ? other : choices[0];
  const value = against === undefined ? null : axis === 'uf' ? against : Number(against);
  const a = base ? { status: 'ready', insights: base } : { status: 'loading' };
  const b = useSide(
    { ...scope, [axis]: value === null ? scope[axis] : value },
    load && Boolean(base) && value !== null,
  );
  return (
    <section className="vj-block" id="sj-comparar">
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
            {choices.map((choice) => (
              <button
                key={choice || 'br'}
                type="button"
                role="radio"
                aria-checked={against === choice}
                onClick={() => setOther(choice)}
              >
                {label(axis, choice)}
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
    </section>
  );
}
