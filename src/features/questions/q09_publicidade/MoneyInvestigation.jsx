import { useState } from 'react';
import { FileText, Flag, Radio, Smartphone, Video } from 'lucide-react';
import useMoneyDistribution from './useMoneyDistribution.js';
import './money-investigation.css';

const icons = { file: FileText, flag: Flag, radio: Radio, phone: Smartphone, video: Video };
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const decimal = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const feedback = {
  loading: 'Consultando as despesas declaradas neste recorte…',
  empty: 'Não encontramos despesas identificadas como publicidade neste recorte.',
  unavailable:
    'Este ano já está previsto na investigação, mas os dados ainda não estão disponíveis neste ambiente.',
  incompatible:
    'Os valores líquidos deste recorte não permitem calcular uma distribuição proporcional.',
  error: 'Não foi possível consultar o acervo agora.',
};

function MoneyNotes({ rows }) {
  const [selected, setSelected] = useState(null);
  const active = rows.find((row) => row.id === selected) || rows[0];
  const leaders = rows.filter((row) => row.value === rows[0].value);
  return (
    <>
      <div className="q9-notes">
        {rows.map((row, index) => {
          const Icon = icons[row.icon];
          return (
            <button
              key={row.id}
              type="button"
              data-mode={row.id}
              style={{ '--order': index }}
              aria-pressed={row.id === active.id}
              aria-controls="q9-mode-detail"
              onClick={() => setSelected(row.id)}
            >
              <Icon aria-hidden="true" />
              <span>{row.label}</span>
              <strong>{reais.format(row.units / 100)}</strong>
              <small>{decimal.format(row.units / 100)}% do total publicitário</small>
            </button>
          );
        })}
      </div>
      <div className="q9-proportions" aria-hidden="true">
        {rows.map((row) => (
          <span key={row.id} data-mode={row.id} style={{ width: row.share + '%' }} />
        ))}
      </div>
      <p id="q9-mode-detail" aria-live="polite">
        <strong>{active.label}.</strong> Inclui {active.categories.join(', ')}.
      </p>
      <p>
        {leaders.length === 1
          ? `${activeLabel(leaders[0])} representa a maior parcela neste recorte, com ${reais.format(leaders[0].units / 100)} de cada R$ 100.`
          : `${leaders.map(activeLabel).join(' e ')} dividem a maior parcela neste recorte, com ${reais.format(leaders[0].units / 100)} de cada R$ 100 por modalidade.`}
      </p>
      <details>
        <summary>Como o Arquivo calculou essa divisão</summary>
        <p>
          Os valores contratados de cada modalidade são divididos pelo total identificado como
          publicidade no recorte. Gastos de campanha cuja natureza publicitária é indeterminada
          ficam fora desse total.
        </p>
      </details>
    </>
  );
}

function activeLabel(row) {
  return row.label;
}

export default function MoneyInvestigation({ scope }) {
  const { status, rows, retry } = useMoneyDistribution(scope);
  const [revealed, setRevealed] = useState(false);
  return (
    <section className="q9-shell-content q9-money" aria-labelledby="q9-money-title">
      <span>Descobrir / Investigação A</span>
      <h2 id="q9-money-title">Para onde vão R$ 100 de publicidade?</h2>
      <p>
        Veja como cada R$ 100 em despesas identificadas como publicidade se divide entre as
        modalidades deste recorte.
      </p>
      <div className="q9-note-stage">
        <div
          className="q9-note"
          aria-hidden="true"
          onPointerMove={(event) => {
            if (event.pointerType !== 'mouse') return;
            const box = event.currentTarget.getBoundingClientRect();
            event.currentTarget.style.setProperty(
              '--tilt',
              ((event.clientX - box.left) / box.width - 0.5) * 20 + 'deg',
            );
          }}
          onPointerLeave={(event) => event.currentTarget.style.removeProperty('--tilt')}
        >
          <small>ARQUIVO DA DEMOCRACIA</small>
          <strong>R$ 100</strong>
          <small>UNIDADE DE LEITURA · PUBLICIDADE ELEITORAL</small>
        </div>
      </div>
      {status === 'ready' ? (
        <>
          <button
            type="button"
            aria-expanded={revealed}
            aria-controls="q9-money-distribution"
            onClick={() => setRevealed((value) => !value)}
          >
            {revealed ? 'Recolher distribuição' : 'Ver a distribuição'}
          </button>
          <div id="q9-money-distribution" hidden={!revealed}>
            {revealed && <MoneyNotes rows={rows} />}
          </div>
        </>
      ) : (
        <div className="q9-shell-pending" role="status">
          <p>{feedback[status]}</p>
          {status === 'error' && (
            <button type="button" onClick={retry}>
              Tentar novamente
            </button>
          )}
        </div>
      )}
    </section>
  );
}
