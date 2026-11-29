import { useEffect, useState } from 'react';
import { catalogQuery } from '../../../catalog/logic.js';
import { request } from '../../../data/client.js';
import useMotionPreference from '../../../hooks/useMotionPreference.js';
import ElectoralCard from './ElectoralCard.jsx';
import { electoralCard, observedPeriod, plannedPeriod } from './heroData.js';
import './electoral-hero.css';

const format = new Intl.NumberFormat('pt-BR');

const newSeed = () => Math.floor(Math.random() * 2 ** 32);

function ElectoralDeck({ scope, onGo }) {
  const [draw, setDraw] = useState(() => ({ seed: newSeed(), previous: '' }));
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const reducedMotion = useMotionPreference();
  const people = result?.people || [];
  const loading = result?.draw !== draw;
  const error = !loading && result.error;
  const query = catalogQuery({ ...scope, ...draw });
  useEffect(() => {
    const controller = new AbortController();
    request('/catalogo/pessoas/baralho?' + query, {
      signal: controller.signal,
      timeout: 45000,
    })
      .then(({ rows }) => {
        if (controller.signal.aborted) return;
        setSelected(null);
        setResult({ draw, people: rows.map(electoralCard) });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult((current) => ({ draw, people: current?.people || [], error: true }));
      });
    return () => controller.abort();
  }, [draw, query]);

  const shuffle = () => {
    if (loading) return;
    setDraw({ seed: newSeed(), previous: people.map((person) => person.id_candidato).join(',') });
  };
  if (!people.length)
    return (
      <div className="q10-deck-empty">
        <span>FICHÁRIO ELEITORAL</span>
        <p role="status">
          {loading
            ? 'Buscando fichas no acervo…'
            : error
              ? 'O acervo não respondeu à consulta de fichas.'
              : 'Nenhuma ficha encontrada neste recorte.'}
        </p>
        {error && (
          <button type="button" onClick={shuffle}>
            Tentar novamente
          </button>
        )}
      </div>
    );

  const current = people.findIndex((person) => person.id_candidato === selected);
  const active = Math.max(0, current);
  const person = people[active];
  return (
    <div className="q10-deck">
      <div
        className="q10-deck-stage"
        onPointerMove={
          reducedMotion
            ? undefined
            : (event) => {
                if (event.pointerType !== 'mouse') return;
                const node = event.currentTarget;
                const rect = node.getBoundingClientRect();
                node.style.setProperty(
                  '--q10-tilt',
                  ((event.clientX - rect.left) / rect.width - 0.5) * 10 + 'deg',
                );
              }
        }
        onPointerLeave={(event) => event.currentTarget.style.removeProperty('--q10-tilt')}
      >
        {people.map((entry, index) => (
          <ElectoralCard
            key={entry.id_candidato}
            person={entry}
            active={index === active}
            position={(index - active + people.length) % people.length}
            onSelect={
              people.length > 1
                ? () =>
                    setSelected(
                      (index === active ? people[(index + 1) % people.length] : entry).id_candidato,
                    )
                : undefined
            }
          />
        ))}
      </div>
      <div className="q10-deck-controls" role="group" aria-label="Fichas eleitorais em destaque">
        <button type="button" onClick={shuffle} disabled={loading}>
          {loading ? 'Embaralhando…' : error ? 'Tentar embaralhar novamente' : 'Embaralhar fichas'}
        </button>
        {onGo && (
          <button
            type="button"
            className="q10-deck-profile"
            onClick={() =>
              onGo('candidatos', 'perfil', '', {
                pessoaId: person.id_candidato,
                candidaturaId: person.ultima_candidatura_id || '',
              })
            }
          >
            Ver trajetória →
          </button>
        )}
      </div>
      <p className="q10-deck-status" role="status">
        {loading
          ? 'Buscando outras fichas…'
          : error
            ? 'Não foi possível renovar o baralho. As fichas atuais continuam disponíveis.'
            : `Ficha de ${person.name}.`}
      </p>
    </div>
  );
}

export default function ElectoralHero({ data, loading, error, scope, onGo }) {
  const observed = observedPeriod(data?.rows);
  const total = data?.summary?.pessoas;
  return (
    <header className="q10-electoral-hero">
      <div className="q10-hero-copy">
        <p className="q10-hero-kicker">ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 10</p>
        <h1>Uma vida nas urnas.</h1>
        <p className="q10-hero-lede">
          Mais de duas décadas de histórias eleitorais, primeiras candidaturas, vitórias, derrotas,
          permanências e retornos.
        </p>
        <p>
          Uma candidatura é só uma página. Reunir os registros da mesma pessoa ajuda a enxergar o
          que mudou entre uma eleição e outra.
        </p>
        <dl className="q10-hero-metrics">
          <div>
            <dt>Pessoas identificadas</dt>
            <dd>{Number.isInteger(total) ? format.format(total) : '—'}</dd>
          </div>
          <div>
            <dt>Período observado</dt>
            <dd>{observed || '—'}</dd>
          </div>
          <div>
            <dt>Período previsto</dt>
            <dd>{plannedPeriod}</dd>
          </div>
        </dl>
        {loading && (
          <p className="q10-hero-note" role="status">
            Conferindo os indicadores do recorte…
          </p>
        )}
        {error && (
          <p className="q10-hero-note" role="status">
            Indicadores indisponíveis para este recorte.
          </p>
        )}
        <p className="q10-hero-note">
          Os indicadores usam os registros identificados no recorte. O período previsto inclui 2026.
          O período observado reflete as eleições com dados no acervo.
        </p>
      </div>
      <ElectoralDeck key={catalogQuery(scope)} scope={scope} onGo={onGo} />
    </header>
  );
}
