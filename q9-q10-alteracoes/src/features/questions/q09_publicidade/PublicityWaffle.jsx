import { useEffect, useMemo, useState } from 'react';
import { request } from '../../../data/client.js';
import { buildDespesasQuery } from '../../../components/exhibition/publicityScope.js';
import { FAMILIES, TRACKS, buildTiles, headlineFor, summarizeYear } from './waffle.js';
import './publicity-waffle.css';

const reais = (value) =>
  value == null
    ? '—'
    : value >= 1e6
      ? 'R$ ' + (value / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi'
      : 'R$ ' + Math.round(value).toLocaleString('pt-BR');

function Waffle({ summary, focus, label }) {
  const tiles = buildTiles(summary.counts);
  return (
    <svg
      className="pw-grid"
      viewBox="0 0 109 109"
      role="img"
      aria-label={`${label}: ${FAMILIES.map((f) => `${f.label} ${summary.counts[f.id]}`).join(', ')} de cada 100`}
    >
      {tiles.map((id, i) => {
        const col = Math.floor(i / 10);
        const row = 9 - (i % 10);
        const family = FAMILIES.find((f) => f.id === id);
        return (
          <rect
            key={i}
            className="pw-tile"
            style={{ '--i': i }}
            x={col * 11}
            y={row * 11}
            width="10"
            height="10"
            rx="1.6"
            fill={family.color}
            opacity={focus && focus !== id ? 0.18 : 1}
          />
        );
      })}
    </svg>
  );
}

export default function PublicityWaffle() {
  const [trackId, setTrackId] = useState('cidade');
  const [focus, setFocus] = useState(null);
  const [years, setYears] = useState({});
  const track = TRACKS.find((t) => t.id === trackId);

  useEffect(() => {
    const ac = new AbortController();
    setFocus(null);
    setYears(Object.fromEntries(track.years.map((y) => [y, { status: 'loading' }])));
    track.years.forEach((ano) => {
      const query = buildDespesasQuery({ ano, cargo: track.cargo, criterio: 'sugeridas' });
      request('/bdr/q9/despesas?' + query, { signal: ac.signal, timeout: 60000 })
        .then((data) => {
          if (ac.signal.aborted) return;
          const summary = summarizeYear(ano, data);
          setYears((prev) => ({
            ...prev,
            [ano]: summary ? { status: 'ok', summary } : { status: 'empty' },
          }));
        })
        .catch(() => {
          if (!ac.signal.aborted) setYears((prev) => ({ ...prev, [ano]: { status: 'error' } }));
        });
    });
    return () => ac.abort();
  }, [track]);

  const ready = track.years.map((y) => years[y]?.summary).filter(Boolean);
  const headline = useMemo(() => headlineFor(ready, track), [years, track]); // eslint-disable-line react-hooks/exhaustive-deps
  const loading = track.years.some((y) => years[y]?.status === 'loading');

  return (
    <section className="pw" aria-labelledby="pw-title">
      <div className="pw-tabs" role="group" aria-label="Tipo de eleição">
        {TRACKS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={t.id === trackId ? 'is-on' : ''}
            aria-pressed={t.id === trackId}
            onClick={() => setTrackId(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <h3 id="pw-title" className="pw-title">
        {headline.title || (loading ? 'Somando as notas fiscais das campanhas…' : 'Sem dados para este recorte.')}
      </h3>
      {headline.sub && <p className="pw-sub">{headline.sub}</p>}
      <p className="pw-note">
        Cada quadrado é R$ 1 de cada R$ 100 gastos em publicidade identificada de{' '}
        {track.subject}, nas seis UFs do acervo.
      </p>

      <div className="pw-row">
        {track.years.map((ano) => {
          const state = years[ano] || { status: 'loading' };
          return (
            <figure key={ano} className="pw-year">
              <figcaption>
                <strong>{ano}</strong>
                {state.summary?.partial && <span className="pw-flag">contas ainda chegando</span>}
              </figcaption>
              {state.status === 'ok' ? (
                <>
                  <Waffle summary={state.summary} focus={focus} label={'Eleição de ' + ano} />
                  <p className="pw-money">
                    {reais(state.summary.publicidade)} em publicidade
                    {state.summary.totalCampanha
                      ? ` (${Math.round((100 * state.summary.publicidade) / state.summary.totalCampanha)}% de tudo que a campanha gastou)`
                      : ''}
                  </p>
                </>
              ) : (
                <p className="pw-empty">
                  {state.status === 'loading'
                    ? 'Carregando…'
                    : state.status === 'empty'
                      ? 'O acervo ainda não tem despesas de publicidade deste ano.'
                      : 'A consulta não respondeu para este ano.'}
                </p>
              )}
            </figure>
          );
        })}
      </div>

      {ready.length > 0 && (
        <div className="pw-key" style={{ '--n': track.years.length }} role="table" aria-label="Reais em cada R$ 100 de publicidade, por tipo e ano">
          <p className="pw-key-help">Reais em cada R$ 100. Toque num tipo para destacá-lo.</p>
          <div role="row" className="pw-key-row pw-key-head">
            <span role="columnheader">Tipo</span>
            {track.years.map((y) => (
              <span key={y} role="columnheader">
                {y}
              </span>
            ))}
          </div>
          {FAMILIES.map((f) => (
            <div
              key={f.id}
              role="row"
              className={'pw-key-row' + (focus === f.id ? ' is-focus' : '')}
            >
              <span role="rowheader">
                <button
                  type="button"
                  aria-pressed={focus === f.id}
                  onClick={() => setFocus(focus === f.id ? null : f.id)}
                >
                  <i style={{ background: f.color }} aria-hidden="true" />
                  <span>
                    {f.label}
                    <small>{f.hint}</small>
                  </span>
                </button>
              </span>
              {track.years.map((y) => (
                <b key={y} role="cell">
                  {years[y]?.summary ? years[y].summary.counts[f.id] : '—'}
                </b>
              ))}
            </div>
          ))}
        </div>
      )}

      <p className="pw-limits">
        Valor contratado, em reais da época. Não mede quantas pessoas viram o material nem prova que
        a publicidade trouxe votos. Parte da classificação ainda está em revisão e fica no
        detalhamento abaixo.
      </p>
    </section>
  );
}
