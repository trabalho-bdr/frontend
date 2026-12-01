import { AXES, FUNDING } from './format.js';

// Padrão de hachura usado por "sem classificação" e "não informado" (identidade não depende só da cor).
export function HatchDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        <pattern
          id="qb-hatch"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="6" height="6" fill="#ebe5d9" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#a69c88" strokeWidth="1.5" />
        </pattern>
      </defs>
    </svg>
  );
}

export function Swatch({ item }) {
  const hatch = String(item.color).startsWith('url(');
  return (
    <i
      className={'qb-swatch' + (hatch ? ' is-hatch' : '')}
      style={hatch ? undefined : { background: item.color }}
    />
  );
}

export function Legend({ items }) {
  return (
    <ul className="qb-legend">
      {items.map((item) => (
        <li key={item.key || item.label}>
          <Swatch item={item} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export const axisLegend = AXES;
export const fundingLegend = Object.entries(FUNDING).map(([key, value]) => ({ key, ...value }));

export function Status({ result, label, children }) {
  if (result.error)
    return (
      <p className="qb-state" role="status">
        Não foi possível consultar {label}. Verifique se a API está em execução e se
        LOCAL_DUCKDB_PATH aponta para a base local.{' '}
        <button type="button" onClick={result.retry}>
          Tentar novamente
        </button>
      </p>
    );
  if (!result.data)
    return (
      <p className="qb-state is-loading" role="status">
        Consultando {label}…
      </p>
    );
  return children(result.data);
}

export function Block({ kicker, title, lead, children }) {
  return (
    <section className="qb-block">
      {kicker && <span className="qb-kicker">{kicker}</span>}
      <h2>{title}</h2>
      {lead && <p className="qb-lead">{lead}</p>}
      {children}
    </section>
  );
}

export function DataTable({ caption, head, rows }) {
  return (
    <details className="qb-table">
      <summary>Ver os números</summary>
      <p>{caption}</p>
      <ul>
        {rows.map((row, i) => (
          <li key={i}>
            <strong>{row[0]}</strong>
            <dl>
              {row.slice(1).map((cell, j) => (
                <div key={j}>
                  <dt>{head[j + 1]}</dt>
                  <dd>{cell}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Method({ items }) {
  return (
    <aside className="qb-method">
      <h3>Como ler e limites</h3>
      <ul>
        {items.filter(Boolean).map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </aside>
  );
}
