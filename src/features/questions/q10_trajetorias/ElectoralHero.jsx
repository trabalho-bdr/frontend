import { useState } from 'react';
import { useCatalog } from '../../../catalog/useCatalog.jsx';
import ElectoralCard from './ElectoralCard.jsx';
import { electoralCard, observedPeriod, plannedPeriod } from './heroData.js';
import './electoral-hero.css';

const format = new Intl.NumberFormat('pt-BR');

function ElectoralDeck({ people, onGo }) {
  const [selected, setSelected] = useState(null);
  const current = people.findIndex((person) => person.id_candidato === selected);
  const active = Math.max(0, current);
  const person = people[active];
  return (
    <div className="q10-deck">
      <div
        className="q10-deck-stage"
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse') return;
          const node = event.currentTarget;
          const rect = node.getBoundingClientRect();
          node.style.setProperty(
            '--q10-tilt',
            ((event.clientX - rect.left) / rect.width - 0.5) * 10 + 'deg',
          );
        }}
        onPointerLeave={(event) => event.currentTarget.style.removeProperty('--q10-tilt')}
      >
        {people.map((entry, index) => (
          <ElectoralCard
            key={entry.id_candidato}
            person={entry}
            active={index === active}
            position={(index - active + people.length) % people.length}
          />
        ))}
      </div>
      <div className="q10-deck-controls" role="group" aria-label="Fichas eleitorais em destaque">
        {people.map((entry, index) => (
          <button
            key={entry.id_candidato}
            type="button"
            aria-pressed={active === index}
            aria-label={'Mostrar ficha de ' + entry.name}
            onClick={() => setSelected(entry.id_candidato)}
          >
            {String(index + 1).padStart(2, '0')}
          </button>
        ))}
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
    </div>
  );
}

export default function ElectoralHero({ data, loading, error, scope, onGo }) {
  const records = useCatalog('pessoas', { ...scope, ordem: 'antigas', limit: 3 }, true, 300);
  const people = (records.data?.rows || [])
    .filter((row) => row.id_candidato && (row.nome_pessoa || row.nome))
    .map(electoralCard);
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
          Os indicadores usam os registros identificados no recorte. O período previsto inclui 2026,
          que ainda não integra a série analisada.
        </p>
      </div>
      {people.length ? (
        <ElectoralDeck people={people} onGo={onGo} />
      ) : (
        <div className="q10-deck-empty">
          <span>FICHÁRIO ELEITORAL</span>
          <p role="status">
            {records.loading
              ? 'Buscando fichas no acervo…'
              : records.error
                ? 'O acervo não respondeu à consulta de fichas.'
                : 'Nenhuma ficha encontrada neste recorte.'}
          </p>
          {records.error && (
            <button type="button" onClick={records.retry}>
              Tentar novamente
            </button>
          )}
        </div>
      )}
    </header>
  );
}
