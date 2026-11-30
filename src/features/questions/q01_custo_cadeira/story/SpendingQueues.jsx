import { useId, useState } from 'react';
import { amount, int, money, pct, share } from './costStory.js';

export default function SpendingQueues({ bands, row, factor, unit }) {
  const person = useId();
  const [selection, setSelection] = useState(null);
  if (!bands.length)
    return (
      <p className="cs-note">
        Sem candidaturas com despesa conhecida e resultado definido neste recorte.
      </p>
    );
  const selected = bands.find((band) => band.faixa === selection);
  const covered = bands.reduce((sum, band) => sum + band.candidaturas, 0);
  return (
    <div className="cs-queues">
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
                Faixa {band.faixa}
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
                <strong>{pct(proportion)}</strong>
                <span>
                  {int(band.eleitos)} eleitos de {int(band.candidaturas)}
                </span>
                <span>
                  {money(amount(band.minimo, factor))} a {money(amount(band.maximo, factor))}
                </span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      {selected && (
        <p className="cs-note" aria-live="polite">
          Na faixa {selected.faixa}, foram registrados {int(selected.eleitos)} eleitos entre{' '}
          {int(selected.candidaturas)} candidaturas, ou{' '}
          {pct(share(selected.eleitos, selected.candidaturas))}.
        </p>
      )}
      <p className="cs-note">
        {unit}. Despesa conhecida em {int(row.com_valor)} de {int(row.candidaturas)} candidaturas.
        Entram nas filas {int(covered)} registros com despesa conhecida e resultado definido. As
        faixas dividem o conjunto ordenado por despesa em até quatro grupos de tamanho semelhante.
        Despesas empatadas podem aparecer em faixas vizinhas.
      </p>
      <p className="cs-warn">
        As proporções descrevem a eleição observada. Os dados por faixa não permitem estimar o
        efeito de gastar mais.
      </p>
    </div>
  );
}
