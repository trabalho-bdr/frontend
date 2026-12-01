import { useMemo, useState } from 'react';
import { arrangeSeats, int, money, quorum } from './costStory.js';

const STATE_LABEL = { informado: 'Despesa informada', zero: 'Zero declarado', ausente: 'Despesa ausente' };

export default function Hemicycle({ eleitos, rateio, factor, totalEleitos }) {
  const [picked, setPicked] = useState(null);
  const seats = useMemo(() => arrangeSeats(eleitos, rateio, factor || 1), [eleitos, rateio, factor]);
  if (!seats.length) return <p className="cs-empty">Sem eleitos nominais neste recorte.</p>;
  const q = quorum(seats);
  const max = Math.max(...seats.map((s) => s.total), 1);
  const radius = (s) => 6 + 8 * Math.sqrt(s.total / max);
  const seat = picked != null ? seats.find((s) => s.id === picked) : null;
  return (
    <div className="cs-hemi">
      <ul className="cs-quorum" aria-label="Quórum de dados">
        <li><i className="cs-led is-ok" aria-hidden="true" /> {q.informado} com despesa informada</li>
        <li><i className="cs-led is-zero" aria-hidden="true" /> {q.zero} com zero declarado</li>
        <li><i className="cs-led is-miss" aria-hidden="true" /> {q.ausente} com despesa ausente</li>
      </ul>
      <svg viewBox="0 0 600 330" role="group" aria-label={`Plenário com ${seats.length} eleitos`}>
        <defs>
          <pattern id="cs-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--cs-card)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--cs-mute)" strokeWidth="2" />
          </pattern>
          {seats.map((s) => {
            const own = s.total ? (s.own ?? 0) / s.total : 0;
            return (
              <linearGradient key={s.id} id={`cs-g-${s.id}`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="var(--cs-navy)" />
                <stop offset={own} stopColor="var(--cs-navy)" />
                <stop offset={own} stopColor="var(--cs-red)" />
                <stop offset="1" stopColor="var(--cs-red)" />
              </linearGradient>
            );
          })}
        </defs>
        {seats.map((s, i) => (
          <g
            key={s.id}
            className={'cs-seat' + (picked === s.id ? ' is-picked' : '')}
            style={{ '--i': i }}
            role="button"
            tabIndex={0}
            aria-label={`${s.nome}, ${s.partido || 'sem partido'}. ${STATE_LABEL[s.state]}.`}
            onClick={() => setPicked(picked === s.id ? null : s.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setPicked(picked === s.id ? null : s.id))}
          >
            <circle
              cx={s.x}
              cy={s.y}
              r={radius(s)}
              fill={s.state === 'ausente' ? 'url(#cs-hatch)' : s.state === 'zero' ? 'var(--cs-card)' : `url(#cs-g-${s.id})`}
              stroke={s.state === 'informado' ? 'none' : 'var(--cs-ink)'}
              strokeWidth="1.5"
            />
          </g>
        ))}
      </svg>
      <p className="cs-hemi-read" aria-live="polite">
        {seat
          ? `${seat.nome} (${seat.partido || 'sem partido'}${seat.municipio ? ', ' + seat.municipio : ''}) — ${int(seat.votos)} votos. ` +
            (seat.own == null ? 'Despesa não informada. ' : `Gastou ${money(seat.own)}. `) +
            (rateio != null ? `Parte rateada dos que perderam: ${money(rateio)}.` : '')
          : 'Toque num assento. Azul: o que a pessoa gastou. Vermelho: a parte da conta que vem de quem perdeu, igual para todos. O tamanho mostra o total.'}
      </p>
      <p className="cs-note">
        Amostra dos {seats.length} eleitos mais votados{totalEleitos ? ` de ${int(totalEleitos)} eleitos no recorte` : ''}. O rateio é uma divisão igual: não diz
        quanto cada eleito custou aos derrotados.
      </p>
    </div>
  );
}
