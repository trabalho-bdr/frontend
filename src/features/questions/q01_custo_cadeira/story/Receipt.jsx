import { groups, int, money, pct, share } from './costStory.js';

export default function Receipt({ row }) {
  const lines = [
    ['Total de candidaturas na disputa', int(row.candidaturas)],
    ['Cadeiras conquistadas (eleitos)', int(row.eleitos)],
    ['Soma de todos os gastos declarados', money(row.total)],
    ...groups.map(([key, label]) => [label, money(row[key])]),
    ['Custo coletivo da disputa por cadeira', money(row.valor), 'is-total'],
    ['Gasto dos eleitos ÷ total de cadeiras', money(row.apenas_eleitos)],
    ['Média gasta por quem venceu', money(row.media_eleitos)],
    ['Gasto típico de quem venceu (mediana)', money(row.mediana)],
    [
      'Campanhas que informaram gastos',
      `${int(row.com_valor)} de ${int(row.candidaturas)} · ${pct(share(row.com_valor, row.candidaturas))}`,
    ],
    ['Campanhas sem gasto informado', int(row.candidaturas - row.com_valor), 'is-ghost'],
  ];
  return (
    <div className="cs-receipt-wrap">
      <div className="cs-receipt">
        <p className="cs-r-head">Resumo financeiro da disputa · {row.ano}</p>
        <dl>
          {lines.map(([label, value, modifier], index) => (
            <div className={`cs-line ${modifier || ''}`} key={label} style={{ '--i': index }}>
              <dt>{label}</dt>
              <i aria-hidden="true" />
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="cs-note">
          Valores declarados na época da eleição (reais nominais). O traço indica dado indisponível.
        </p>
        {row.indefinidos > 0 && (
          <details className="cs-note">
            <summary>
              Ver por que {int(row.indefinidos)} candidaturas ficaram com resultado indefinido
            </summary>
            <p>Situações registradas na Justiça Eleitoral para esse grupo:</p>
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
        <strong>{money(row.valor)}</strong>
        <p>É quanto a campanha inteira movimentou, em média, para cada cadeira conquistada.</p>
      </div>
    </div>
  );
}
