import { amount, groups, int, money, pct, share } from './costStory.js';

export default function Receipt({ row, factor, unit }) {
  const monetary = (value) => money(amount(value, factor));
  const lines = [
    ['Candidaturas', int(row.candidaturas)],
    ['Eleitos registrados', int(row.eleitos)],
    ['Despesas conhecidas', monetary(row.total)],
    ...groups.map(([key, label]) => [label, monetary(row[key])]),
    ['Custo agregado por eleito', monetary(row.valor), 'is-total'],
    ['Despesas dos eleitos por eleito registrado', monetary(row.apenas_eleitos)],
    ['Média das despesas conhecidas dos eleitos', monetary(row.media_eleitos)],
    ['Mediana das despesas conhecidas dos eleitos', monetary(row.mediana)],
    [
      'Com despesa conhecida',
      `${int(row.com_valor)} de ${int(row.candidaturas)} · ${pct(share(row.com_valor, row.candidaturas))}`,
    ],
    ['Sem despesa conhecida', int(row.candidaturas - row.com_valor), 'is-ghost'],
  ];
  return (
    <div className="cs-receipt-wrap">
      <div className="cs-receipt">
        <p className="cs-r-head">Conta da disputa · {row.ano}</p>
        <dl>
          {lines.map(([label, value, modifier], index) => (
            <div className={`cs-line ${modifier || ''}`} key={label} style={{ '--i': index }}>
              <dt>{label}</dt>
              <i aria-hidden="true" />
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="cs-note">{unit}. O traço indica valor indisponível.</p>
        {row.indefinidos > 0 && (
          <details className="cs-note">
            <summary>{int(row.indefinidos)} candidaturas com resultado indefinido</summary>
            <p>Situações de registro declaradas neste grupo:</p>
            <ul>
              {Object.entries(row.registros_indefinidos || {}).map(([label, count]) => (
                <li key={label}>
                  {label} · {int(count)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="cs-big">
        <strong>{monetary(row.valor)}</strong>
        <p>Despesas conhecidas de toda a disputa divididas pelos eleitos registrados.</p>
        <p className="cs-note">
          O denominador inclui eleitos sem despesa conhecida. O registro eleitoral indica o
          resultado da disputa.
        </p>
      </div>
    </div>
  );
}
