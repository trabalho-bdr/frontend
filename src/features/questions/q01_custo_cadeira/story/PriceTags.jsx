import { money, pct, share, yearStatus } from './costStory.js';

export default function PriceTags({ years, rows, available, databaseYears }) {
  return (
    <ul className="cs-tag-row">
      {years.map((year, index) => {
        const row = rows.find((entry) => entry.ano === year);
        const message =
          yearStatus(year, available, databaseYears) ||
          (!row
            ? 'Sem candidaturas neste filtro.'
            : row.valor == null
              ? 'Sem eleitos ou gastos suficientes para calcular o custo por cadeira.'
              : null);
        return (
          <li
            key={year}
            className={`cs-tag ${message ? 'is-pending' : ''}`}
            style={{ '--i': index }}
          >
            <span>{year}</span>
            {message ? (
              <p>{message}</p>
            ) : (
              <>
                <strong>{money(row.valor)}</strong>
                <small>Custo coletivo por cadeira</small>
              </>
            )}
            {row && <small>{pct(share(row.com_valor, row.candidaturas))} informaram gastos</small>}
          </li>
        );
      })}
    </ul>
  );
}
