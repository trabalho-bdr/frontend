import { allocate, groups, pct, share } from './costStory.js';

export default function HundredDots({ row }) {
  if (!(row.total > 0))
    return (
      <p className="cs-note">
        {row.total === 0 ? 'O total conhecido é zero.' : 'O total de despesas está indisponível.'} A
        composição percentual exige um total positivo.
      </p>
    );
  const expenses = groups.map(([key]) => row[key] ?? 0);
  const dots = allocate(expenses).flatMap((count, group) => Array(count).fill(group));
  return (
    <div className="cs-hundred">
      <svg
        viewBox="0 0 220 220"
        role="img"
        aria-label="Cem pontos representam as proporções das despesas conhecidas por resultado eleitoral"
      >
        {dots.map((group, index) => (
          <circle
            key={index}
            className={`cs-dot cs-group-${group}`}
            style={{ '--i': index }}
            cx={11 + (index % 10) * 22}
            cy={209 - Math.floor(index / 10) * 22}
            r="8"
          />
        ))}
      </svg>
      <div>
        <p className="cs-big">
          <strong>{pct(share(expenses[0], row.total))}</strong> das despesas conhecidas foram de
          quem se elegeu.
        </p>
        <ul className="cs-legend">
          {groups.map(([key, label], index) => (
            <li key={key}>
              <i className={`cs-group-${index}`} aria-hidden="true" />
              {label} <strong>{pct(share(expenses[index], row.total))}</strong>
            </li>
          ))}
        </ul>
        <p className="cs-note">
          Os pontos somam 100 unidades pelo método do maior resto. As proporções usam os valores de
          origem.
        </p>
      </div>
    </div>
  );
}
