import { hundredOf } from './costStory.js';
import { useInView } from './useInView.js';

export default function HundredDots({ row }) {
  const [ref, seen] = useInView();
  const h = hundredOf(row);
  if (!h) return <p className="cs-empty">Sem despesa dos eleitos conhecida para dividir os R$ 100.</p>;
  const dots = Array.from({ length: 100 }, (_, i) => (i < h.eleitos ? 'won' : 'lost'));
  return (
    <div ref={ref} className={'cs-hundred' + (seen ? ' is-in' : '')}>
      <div className="cs-big">
        <b>
          {h.eleitos}
          <small>de R$ 100</small>
        </b>
        <span>foram gastos por quem se elegeu. Os outros R$ {h.derrotados}, por quem não ganhou a cadeira.</span>
      </div>
      <svg viewBox="0 0 440 360" role="img" aria-label={`De cada R$ 100 gastos, R$ ${h.eleitos} foram de eleitos e R$ ${h.derrotados} de quem não se elegeu`}>
        {dots.map((kind, i) => (
          <circle
            key={i}
            className={'cs-dot cs-dot-' + kind}
            style={{ '--i': i }}
            cx={80 + (i % 10) * 32 + 12}
            cy={20 + (9 - Math.floor(i / 10)) * 32 + 12}
            r="12"
          />
        ))}
        <g className="cs-side">
          <rect x="62" y={20 + (9 - Math.floor((h.eleitos - 1) / 10)) * 32} width="3" height={(Math.floor((h.eleitos - 1) / 10) + 1) * 32 - 8} />
          <text transform="translate(52 330) rotate(-90)">Quem se elegeu</text>
        </g>
        <g className="cs-side cs-side-lost">
          <rect x="410" y="20" width="3" height={(9 - Math.floor(h.eleitos / 10)) * 32 + 24} />
          <text transform="translate(430 20) rotate(90)">Quem não se elegeu</text>
        </g>
      </svg>
    </div>
  );
}
