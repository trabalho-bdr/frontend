const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('pt-BR');

export function CampaignMetrics({ metrics }) {
  return (
    <dl className="q9-campaign-metrics" aria-label="Despesas contratadas declaradas">
      <div>
        <dt>Publicidade contratada</dt>
        <dd>{reais.format(metrics.total)}</dd>
      </div>
      {metrics.candidacies !== null && (
        <div>
          <dt>Candidaturas com despesa publicitária</dt>
          <dd>{integer.format(metrics.candidacies)}</dd>
        </div>
      )}
      {metrics.share !== null && (
        <div>
          <dt>Publicidade no total contratado de campanha</dt>
          <dd>{percent.format(metrics.share)}</dd>
        </div>
      )}
    </dl>
  );
}

export function Discovery({ rows }) {
  const leader = rows[0];
  const leading = rows.filter((row) => row.value === leader.value);
  const unspecified = rows.find((row) => row.id === 'unspecified');
  return (
    <div className="q9-discovery">
      <h3>O que os dados revelam</h3>
      <strong>{reais.format(leader.units / 100)}</strong>
      <p>
        {leading.length > 1
          ? `A cada R$ 100, cada uma destas modalidades recebe essa mesma parcela: ${leading.map((row) => row.label).join(' e ')}.`
          : `De cada R$ 100, essa é a maior parcela e corresponde a ${leader.label.toLocaleLowerCase('pt-BR')}.`}
      </p>
      {unspecified?.share >= 5 && (
        <p className="q9-discovery-note">
          Em {reais.format(unspecified.units / 100)} de cada R$ 100, a descrição não informa o tipo
          de publicidade. Essa parcela continua na conta.
        </p>
      )}
    </div>
  );
}

export function CategoryBreakdown({ mode }) {
  if (!mode.breakdown) {
    return (
      <p>
        <strong>O que entra nesse valor</strong>
        <br />
        {(mode.details.length ? mode.details : mode.categories).join(' · ')}
      </p>
    );
  }
  return (
    <div className="q9-category-breakdown">
      <h5>Como esse valor se divide</h5>
      <p>As porcentagens mostram a parte de cada categoria no total desta modalidade.</p>
      <ul>
        {mode.breakdown.map(({ label, value, share }) => (
          <li key={label}>
            <div>
              <strong>{label}</strong>
              <span>
                {reais.format(value / 100)} ·{' '}
                {share > 0 && share < 0.001 ? '< 0,1%' : percent.format(share)}
              </span>
            </div>
            <div className="q9-category-track" aria-hidden="true">
              <span style={{ width: share * 100 + '%' }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
