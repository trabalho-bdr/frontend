import { amount, factorFor, money, pct, share } from './costStory.js';

export default function PriceTags({ years, rows, available, inflation, real }) {
  return (
    <ul className="cs-tag-row">
      {years.map((year, index) => {
        const row = rows.find((entry) => entry.ano === year);
        const factor = factorFor(inflation, year, real);
        const message = !available.includes(year)
          ? 'Ano indisponível no acervo para este cargo.'
          : !row
            ? 'Sem registros no recorte.'
            : row.valor == null
              ? 'Custo agregado indisponível neste recorte.'
              : factor === null
                ? 'Correção monetária indisponível.'
                : null;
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
                <strong>{money(amount(row.valor, factor))}</strong>
                <small>{real ? 'Reais de dezembro de 2024' : 'Reais nominais'}</small>
              </>
            )}
            {row && (
              <small>{pct(share(row.com_valor, row.candidaturas))} com despesa conhecida</small>
            )}
          </li>
        );
      })}
    </ul>
  );
}
