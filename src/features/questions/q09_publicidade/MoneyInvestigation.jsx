import { useState } from 'react';
import Banknote from './Banknote.jsx';
import ModeIllustration from './ModeIllustration.jsx';
import { CampaignMetrics, CategoryBreakdown, Discovery } from './MoneyInsights.jsx';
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
  digital: 'Anúncios na internet e pagamentos para que mais pessoas vejam uma publicação.',
  audiovisual: 'Produção de peças em áudio, vídeo e fotografia.',
  other:
    'Despesas publicitárias de outros tipos. Quando a fonte reúne diferentes meios, o valor fica no grupo de origem.',
  unspecified:
    'A despesa foi identificada como publicidade, mas sua descrição não permite atribuir uma modalidade. Seu valor continua no total.',
};

function TypingSubtitle({ children }) {
  let index = 0;
  return (
    <>
      <span className="q9-subtitle-readable">{children}</span>
      <span aria-hidden="true">
        {children.split(' ').map((word, wordIndex) => (
          <span key={wordIndex}>
            {wordIndex > 0 && ' '}
            <span className="q9-subtitle-word">
              {Array.from(word, (letter, letterIndex) => (
                <span
                  key={letterIndex}
                  className="q9-subtitle-letter"
                  style={{ '--letter': index++ }}
                >
                  {letter}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </>
  );
}

function Proportion({ rows, active, onSelect }) {
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const preview = rows.find((row) => row.id === (hovered || focused || active));
  return (
    <>
      <div className="q9-proportion" role="group" aria-label="Distribuição a cada R$ 100">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            data-mode={row.id}
            data-active={row.id === active}
            aria-pressed={row.id === active}
            aria-controls="q9-mode-detail"
            aria-label={row.label + ': ' + reais.format(row.units / 100) + ' a cada R$ 100'}
            onClick={() => onSelect(row.id)}
            onMouseEnter={() => setHovered(row.id)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setFocused(row.id)}
            onBlur={() => setFocused(null)}
            style={{ flexBasis: row.share + '%' }}
          />
        ))}
      </div>
      <p className="q9-segment-preview" aria-hidden="true">
        {preview.label} · {reais.format(preview.units / 100)}
      </p>
    </>
  );
}

function MoneyScene({ rows, active, onSelect }) {
  const index = rows?.findIndex((row) => row.id === active);
  const highlight = index >= 0 && {
    ...rows[index],
    start: rows.slice(0, index).reduce((sum, row) => sum + row.share, 0),
  };
  return (
    <div className="q9-visual">
      <Banknote highlight={highlight} />
      {rows && (
        <div className="q9-breakdown">
          <h3 className="q9-guide-title">
            <TypingSubtitle>Como ler a barra?</TypingSubtitle>
          </h3>
          <p>
            As faixas somam R$ 100. Escolha uma faixa ou use a lista para destacar essa parte na
            cédula.
          </p>
          <Proportion rows={rows} active={active} onSelect={onSelect} />
          <div className="q9-scale" aria-hidden="true">
            <span>R$ 0</span>
            <span>R$ 100</span>
          </div>
          <Discovery rows={rows} />
        </div>
      )}
    </div>
  );
}

function MoneyStory({ rows, metrics }) {
  const [selected, setSelected] = useState(null);
  const active = rows.find((row) => row.id === selected) || rows[0];
  return (
    <>
      <CampaignMetrics metrics={metrics} />
      <div className="q9-money-story">
        <MoneyScene rows={rows} active={active.id} onSelect={setSelected} />
        <div className="q9-money-analysis">
          <h3 className="q9-guide-title">
            <TypingSubtitle>O que as campanhas contrataram?</TypingSubtitle>
          </h3>
          <p className="q9-guide-text">
            Escolha um tipo de publicidade abaixo para ver o que entra na conta.
          </p>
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
                <dt>Total contratado na seleção</dt>
                <dd>{reais.format(active.value / 100)}</dd>
              </div>
            </dl>
            <CategoryBreakdown mode={active} />
          </div>
          <details>
            <summary>Como o Arquivo calculou essa divisão</summary>
            <p>
              O cálculo divide o valor contratado de cada modalidade pelo total identificado como
              publicidade no recorte. Gastos de campanha cuja natureza publicitária é indeterminada
              ficam fora desse total. Os valores são contratados. O pagamento efetivo é uma medida
              diferente.
            </p>
          </details>
        </div>
      </div>
    </>
  );
}

export default function MoneyInvestigation({ scope }) {
  const { status, rows, metrics, retry } = useMoneyDistribution(scope);
  return (
    <section className="q9-shell-content q9-money" aria-labelledby="q9-money-title">
      <span>Descobrir / Investigação A</span>
      <h2 id="q9-money-title" className="q9-money-lede">
        <TypingSubtitle>E se todo o gasto com publicidade coubesse em R$ 100?</TypingSubtitle>
      </h2>
      <p className="q9-guide-text">
        Veja quanto dessa quantia vai para cada tipo de publicidade nos dados que você selecionou.
      </p>
      {status === 'ready' ? (
        <MoneyStory rows={rows} metrics={metrics} />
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
