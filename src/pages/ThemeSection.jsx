import { themeExplorations } from '../data/themeExplorations.js';
import './money-section.css';
export default function ThemeSection({ topic, active, onGo, children, compact = false }) {
  const theme = themeExplorations[topic],
    selected = theme.items.find((item) => item.id === active) || theme.items[0];
  return (
    <section className={'money-section theme-section' + (compact ? ' theme-section-story' : '')}>
      {!compact && (
        <header className="money-section-heading">
          <span>{theme.title.toUpperCase()}</span>
          <h1>{theme.heading}</h1>
          <p>{theme.description}</p>
        </header>
      )}
      {theme.items.length > 1 && (
        <nav
          className="money-threads"
          style={{ '--thread-count': theme.items.length }}
          aria-label={'Explorações de ' + theme.title}
        >
          {theme.items.map((item) => (
            <button
              key={item.id}
              aria-current={item.id === selected.id ? 'page' : undefined}
              onClick={() => onGo(item.page, item.id, topic)}
            >
              <strong>{item.label}</strong>
              {!compact && <span>{item.note}</span>}
            </button>
          ))}
        </nav>
      )}
      {!compact && topic !== 'voto' && (selected.guide || selected.limit) && (
        <aside
          className="theme-reading-guide"
          aria-label="Como esta exploração responde à pergunta"
        >
          {selected.guide && (
            <p>
              {selected.question && <b>Pergunta {String(selected.question).padStart(2, '0')} · </b>}
              {selected.guide}
            </p>
          )}
          {selected.limit && (
            <p>
              <b>Limite desta leitura: </b>
              {selected.limit}
            </p>
          )}
        </aside>
      )}
      {children}
    </section>
  );
}
