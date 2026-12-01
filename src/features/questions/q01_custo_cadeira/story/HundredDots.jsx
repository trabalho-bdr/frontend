import { allocate, groups, pct, share } from './costStory.js';

export default function HundredDots({ row }) {
  if (!(row.total > 0))
    return (
      <p className="cs-note">
        {row.total === 0
          ? 'Todas as despesas informadas neste recorte são R$ 0,00.'
          : 'Não há valores de despesa disponíveis neste recorte.'}{' '}
        Para dividir cada R$ 100 em fatias, é preciso ter um gasto total maior que zero.
      </p>
    );
  const expenses = groups.map(([key]) => row[key] ?? 0);
  const dots = allocate(expenses).flatMap((count, group) => Array(count).fill(group));
  return (
    <div className="cs-hundred">
      <svg
        viewBox="0 0 220 220"
        role="img"
        aria-label="Cem pontos representam como cada R$ 100 da campanha se dividiu entre eleitos, não eleitos, suplentes e indefinidos"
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
          <strong>{pct(share(expenses[0], row.total))}</strong> de todo o dinheiro da campanha
          esteve nas mãos de quem conquistou uma cadeira.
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
          Mesmo quem não vence pesa no placar: nas eleições para vereador e deputado, os votos de
          suplentes e não eleitos entram na conta do partido e ajudam a conquistar mais cadeiras.
        </p>
      </div>
    </div>
  );
}
