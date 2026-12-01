import { useState } from 'react';
import { bandForSpend, int, money, queueText, spendFromSlider } from './costStory.js';
import { useInView } from './useInView.js';

const PERSON = 'M-3.6 7.2V4.4a3.6 3.6 0 0 1 7.2 0v2.8z';

function Crowd({ taxa, label, active }) {
  const filled = Math.round(taxa);
  return (
    <svg viewBox="0 0 100 100" className={'cs-crowd' + (active ? ' is-active' : '')} role="img" aria-label={`${label}: ${filled} de cada 100 se elegeram`}>
      {Array.from({ length: 100 }, (_, i) => {
        const on = 99 - i < filled;
        return (
          <g key={i} className={on ? 'on' : 'off'} transform={`translate(${(i % 10) * 10 + 5} ${Math.floor(i / 10) * 10 + 3})`}>
            <circle cy="0.6" r="2.3" />
            <path d={PERSON} transform="scale(.8) translate(0 1.2)" />
          </g>
        );
      })}
    </svg>
  );
}

export default function SpendingQueues({ bands }) {
  const [ref, seen] = useInView();
  const [t, setT] = useState(0.5);
  const sorted = [...(bands || [])].sort((a, b) => a.faixa - b.faixa);
  if (sorted.length < 2) return <p className="cs-empty">Sem faixas de gasto suficientes neste recorte.</p>;
  const lo = Math.max(1, sorted[0].minimo || 100);
  const x = spendFromSlider(t, lo, sorted.at(-1).maximo);
  const band = bandForSpend(sorted, x);
  return (
    <div ref={ref} className={'cs-queues' + (seen ? ' is-in' : '')}>
      <div className="cs-queue-grid">
        {sorted.map((b) => (
          <figure key={b.faixa}>
            <figcaption>
              <b>Faixa {b.faixa}</b>
              <span>
                {money(b.minimo)} a {money(b.maximo)}
              </span>
            </figcaption>
            <Crowd taxa={b.taxa} label={`Faixa ${b.faixa}`} active={band?.faixa === b.faixa} />
            <p>
              <b>{Math.round(b.taxa)}</b> de 100 se elegeram <small>({int(b.candidaturas)} candidaturas)</small>
            </p>
          </figure>
        ))}
      </div>
      <p className="cs-warn">
        Gastar mais e se eleger mais andam juntos, mas isso não prova que dinheiro compra voto: o dinheiro tende a ir para quem já tem chance.
      </p>
      <div className="cs-sim">
        <h3>E se eu gastasse…?</h3>
        <label className="cs-range">
          Gasto da campanha: <b>{money(x)}</b>
          <input type="range" min="0" max="1" step="0.005" value={t} onChange={(e) => setT(Number(e.target.value))} aria-label="Gasto da campanha em reais" />
        </label>
        <p aria-live="polite">{queueText(band, x)} Valores nominais; é uma descrição do que aconteceu, não uma previsão.</p>
      </div>
    </div>
  );
}
