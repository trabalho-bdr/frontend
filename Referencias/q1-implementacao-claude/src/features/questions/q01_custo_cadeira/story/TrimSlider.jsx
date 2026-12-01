import { useState } from 'react';
import { money, pct, trimLimit, trimMean, trimText } from './costStory.js';

export default function TrimSlider({ dist, factor }) {
  const [k, setK] = useState(0);
  const limit = dist ? trimLimit(dist) : 0;
  if (!dist || !dist.com_valor || limit < 1) return <p className="cs-empty">Sem despesas de eleitos suficientes para o controle.</p>;
  const f = factor || 1;
  const bars = dist.topo.slice(0, Math.min(24, limit));
  const max = bars[0] * f;
  const H = 180;
  const y = (v) => H - (v / max) * H;
  const mean = trimMean(dist, k, f);
  const median = dist.mediana * f;
  return (
    <div className="cs-trim">
      <p className="cs-trim-text" aria-live="polite">
        {trimText(dist, k, f)}
      </p>
      <svg viewBox={`0 0 ${bars.length * 22 + 80} ${H + 24}`} role="img" aria-label="Maiores gastos entre os eleitos, com a média e a mediana">
        {bars.map((v, i) => (
          <rect key={i} className={'cs-trim-bar' + (i < k ? ' is-out' : '')} x={70 + i * 22} y={y(v * f)} width="16" height={H - y(v * f)} rx="2" />
        ))}
        <line className="cs-trim-mean" x1="0" x2="100%" y1={Math.min(H, y(mean))} y2={Math.min(H, y(mean))} />
        <text className="cs-trim-label" x="0" y={Math.min(H, y(mean)) - 5}>
          média
        </text>
        {median <= max && (
          <>
            <line className="cs-trim-med" x1="0" x2="100%" y1={y(median)} y2={y(median)} />
            <text className="cs-trim-label" x="0" y={y(median) + 13}>
              mediana
            </text>
          </>
        )}
      </svg>
      <label className="cs-range">
        Retirar as campanhas mais caras entre os eleitos: <b>{k}</b>
        <input type="range" min="0" max={limit} step="1" value={k} onChange={(e) => setK(Number(e.target.value))} />
      </label>
      {dist.concentracao_decil != null && (
        <p className="cs-note">
          Entre todas as candidaturas, as 10% de maior despesa concentram {pct(100 * dist.concentracao_decil)} do dinheiro
          gasto. As barras mostram só eleitos.
        </p>
      )}
    </div>
  );
}
