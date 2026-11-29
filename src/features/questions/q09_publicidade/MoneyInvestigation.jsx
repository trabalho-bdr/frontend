import { useState } from 'react';
import Banknote from './Banknote.jsx';
import ModeIllustration from './ModeIllustration.jsx';
import useMoneyDistribution from './useMoneyDistribution.js';
import './money-investigation.css';

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const feedback = {
  loading: 'Consultando as despesas declaradas neste recorte…',
  empty: 'Não encontramos despesas identificadas como publicidade neste recorte.',
  unavailable:
    'Este ano já está previsto na investigação, mas os dados ainda não estão disponíveis neste ambiente.',
  incompatible:
    'Os valores líquidos deste recorte não permitem calcular uma distribuição proporcional.',
  error: 'Não foi possível consultar o acervo agora.',
};
const context = {
  physical:
    'Peças impressas e materiais de campanha que circulam nas ruas ou são distribuídos ao eleitorado.',
  digital: 'Anúncios pagos e impulsionamento identificados nas despesas declaradas.',
  audiovisual: 'Produção de peças em áudio, vídeo e fotografia.',
  other:
    'Despesas publicitárias de outros tipos. Quando a fonte reúne diferentes meios, o valor fica no grupo de origem.',
  unspecified:
    'A despesa foi identificada como publicidade, mas sua descrição não permite atribuir uma modalidade. Seu valor continua no total.',
};

function Proportion({ rows, active }) {
  return (
    <div
      className="q9-proportion"
      role="img"
      aria-label={rows
        .map((row) => row.label + ': ' + reais.format(row.units / 100) + ' a cada R$ 100')
        .join('; ')}
    >
      {rows.map((row) => (
        <span
          key={row.id}
          data-mode={row.id}
          data-active={row.id === active}
          style={{ flexBasis: row.share + '%' }}
        />
      ))}
    </div>
  );
}

function MoneyScene({ rows, active }) {
  return (
    <div className="q9-visual">
      <Banknote />
      {rows && (
        <div className="q9-breakdown">
          <p>Dos R$ 100, cada faixa representa uma parte do gasto.</p>
          <Proportion rows={rows} active={active} />
          <div className="q9-scale" aria-hidden="true">
            <span>R$ 0</span>
            <span>R$ 100</span>
          </div>
        </div>
      )}
    </div>
  );
}

function MoneyStory({ rows }) {
  const [selected, setSelected] = useState(null);
  const active = rows.find((row) => row.id === selected) || rows[0];
  const leading = rows.filter((row) => row.value === rows[0].value);
  const incomplete = leading.some((row) => row.id === 'unspecified');
  return (
    <div className="q9-money-story">
      <MoneyScene rows={rows} active={active.id} />
      <div className="q9-money-analysis">
        <h3>Distribuição por modalidade</h3>
        <ul className="q9-mode-list">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                data-mode={row.id}
                aria-pressed={row.id === active.id}
                aria-controls="q9-mode-detail"
                onClick={() => setSelected(row.id)}
              >
                <ModeIllustration mode={row.id} />
                <span>{row.label}</span>
                <strong>{reais.format(row.units / 100)}</strong>
              </button>
            </li>
          ))}
        </ul>
        <div
          id="q9-mode-detail"
          className="q9-mode-detail"
          data-mode={active.id}
          aria-live="polite"
        >
          <h4>{active.label}</h4>
          <p>{context[active.id]}</p>
          <dl>
            <div>
              <dt>A cada R$ 100</dt>
              <dd>{reais.format(active.units / 100)}</dd>
            </div>
            <div>
              <dt>Valor contratado no recorte</dt>
              <dd>{reais.format(active.value / 100)}</dd>
            </div>
          </dl>
          <p>
            <strong>
              {active.details?.length ? 'Categorias declaradas e padronizadas' : 'Grupos de origem'}
            </strong>
            <br />
            {(active.details?.length ? active.details : active.categories).join(' · ')}
          </p>
        </div>
        <p className="q9-money-summary">
          {incomplete && leading.length === 1
            ? `A maior parcela, ${reais.format(leading[0].units / 100)} de cada R$ 100, corresponde a despesas de publicidade sem modalidade informada.`
            : leading.length === 1
              ? `${leading[0].label} concentra a maior parcela neste recorte, com ${reais.format(leading[0].units / 100)} de cada R$ 100.`
              : `Os maiores valores estão empatados: ${leading.map((row) => row.label + ' (' + reais.format(row.units / 100) + ')').join(' e ')} a cada R$ 100.`}
        </p>
        <details>
          <summary>Como o Arquivo calculou essa divisão</summary>
          <p>
            O cálculo divide o valor contratado de cada modalidade pelo total identificado como
            publicidade no recorte. Gastos de campanha cuja natureza publicitária é indeterminada
            ficam fora desse total.
          </p>
        </details>
      </div>
    </div>
  );
}

export default function MoneyInvestigation({ scope }) {
  const { status, rows, retry } = useMoneyDistribution(scope);
  return (
    <section className="q9-shell-content q9-money" aria-labelledby="q9-money-title">
      <span>Descobrir / Investigação A</span>
      <h2 id="q9-money-title">Para onde vão R$ 100 de publicidade?</h2>
      <p>
        Veja como cada R$ 100 em despesas identificadas como publicidade se divide neste recorte.
      </p>
      {status === 'ready' ? (
        <MoneyStory rows={rows} />
      ) : (
        <div className="q9-money-story">
          <MoneyScene />
          <div className="q9-shell-pending" role="status">
            <p>{feedback[status]}</p>
            {status === 'error' && (
              <button type="button" onClick={retry}>
                Tentar novamente
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
