import { useId, useState } from 'react';
import { int, money, pct, share } from './costStory.js';

function bandTitle(band, totalBands) {
  if (totalBands < 2) return `Faixa ${band.faixa}`;
  if (band.faixa === 1) return 'Faixa 1 · Mais baratas';
  if (band.faixa === totalBands) return `Faixa ${band.faixa} · Mais caras`;
  return `Faixa ${band.faixa}`;
}

export default function SpendingQueues({ bands, row }) {
  const person = useId();
  const [selection, setSelection] = useState(null);
  if (!bands.length)
    return (
      <p className="cs-note">
        Não há candidaturas com gasto informado e resultado definido neste recorte.
      </p>
    );
  const selected = bands.find((band) => band.faixa === selection);
  const covered = bands.reduce((sum, band) => sum + band.candidaturas, 0);
  return (
    <div className="cs-queues">
      <p className="cs-note">
        Dividimos todas as candidaturas em {int(bands.length)} grupos de tamanho parecido, das
        campanhas mais baratas às mais caras. Em cada bloco de 100 figuras, as verdes mostram a
        fatia que conseguiu se eleger. Clique em uma faixa para detalhar.
      </p>
      <svg width="0" height="0" aria-hidden="true" className="cs-symbols">
        <defs>
          <path
            id={person}
            d="M0 -3a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0 -4.4 M-3.2 7V5a3.2 3.2 0 0 1 6.4 0v2z"
          />
        </defs>
      </svg>
      <div className="cs-queue-grid">
        {bands.map((band) => {
          const proportion = share(band.eleitos, band.candidaturas);
          return (
            <figure key={band.faixa}>
              <button
                type="button"
                aria-pressed={selection === band.faixa}
                onClick={() => setSelection(band.faixa)}
              >
                {bandTitle(band, bands.length)}
              </button>
              <svg
                className="cs-crowd"
                viewBox="0 0 100 108"
                role="img"
                aria-label={`${pct(proportion)} de eleitos observados`}
              >
                {Array.from({ length: 100 }, (_, index) => (
                  <use
                    key={index}
                    href={`#${person}`}
                    x={5 + (index % 10) * 10}
                    y={100 - Math.floor(index / 10) * 10.5}
                    className={index < Math.round(proportion) ? 'on' : 'off'}
                    style={{ '--i': index }}
                  />
                ))}
              </svg>
              <figcaption>
                <strong>{pct(proportion)} se elegeram</strong>
                <span>
                  {int(band.eleitos)} eleitos entre {int(band.candidaturas)} campanhas
                </span>
                <span>
                  De {money(band.minimo)} a {money(band.maximo)}
                </span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      {selected && (
        <p className="cs-note" aria-live="polite">
          Na faixa {selected.faixa}, {int(selected.eleitos)} de {int(selected.candidaturas)}{' '}
          candidaturas conquistaram vaga — uma taxa de sucesso de{' '}
          {pct(share(selected.eleitos, selected.candidaturas))}.
        </p>
      )}
      <p className="cs-note">
        Valores nominais declarados. Entram nesta conta {int(covered)} candidaturas com gasto
        informado e resultado definido (de um total de {int(row.candidaturas)} registros). Campanhas
        com exatamente o mesmo valor de despesa podem cair em faixas vizinhas.
      </p>
      <p className="cs-warn">
        Como ler sem cair em armadilha: ver mais eleitos nas faixas mais caras não prova que o
        dinheiro &ldquo;comprou&rdquo; a vaga sozinho. Quem já é conhecido, tenta reeleição ou tem
        forte apoio partidário costuma receber mais fundo eleitoral e doações justamente por já ter
        mais chance de vencer.
      </p>
    </div>
  );
}
