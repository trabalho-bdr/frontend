import { useEffect, useRef, useState } from 'react';
import { amount, int, money, seatLayout } from './costStory.js';

const STAGE_WIDTH = 600;
const STAGE_HEIGHT = 316;

const TIER_LABELS = {
  low: 'Menores despesas',
  'mid-low': 'Abaixo do meio',
  'mid-high': 'Acima do meio',
  high: 'Maiores despesas',
  zero: 'Zero declarado',
  unknown: 'Despesa ausente',
};

function initialsOf(name = '') {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || '—'
  );
}

function SeatAvatar({ id, name, large = false }) {
  const [failedId, setFailedId] = useState(null);
  const available = Boolean(id) && failedId !== id;
  return (
    <span className={`cs-seat-avatar ${large ? 'is-large' : ''}`} aria-hidden="true">
      {available ? (
        <img
          src={`/api/catalogo/fotos/${encodeURIComponent(id)}`}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedId(id)}
        />
      ) : (
        <span>{initialsOf(name)}</span>
      )}
    </span>
  );
}

function formatSeatExpense(gastos, factor) {
  if (gastos == null) return 'Sem despesa declarada';
  if (factor === null) return 'Correção indisponível';
  return money(amount(gastos, factor));
}

function rankDescription(seat) {
  if (!seat.costRank || !seat.knownCount) return 'Despesa não informada na base';
  if (seat.knownCount === 1) return 'Única candidatura eleita com despesa conhecida';
  if (seat.costRank === 1) return `Menor despesa entre ${int(seat.knownCount)} cadeiras`;
  if (seat.costRank === seat.knownCount)
    return `Maior despesa entre ${int(seat.knownCount)} cadeiras`;
  return `${int(seat.costRank)}ª menor despesa entre ${int(seat.knownCount)}`;
}

function popoverCoords(seat) {
  const nx = seat.x / STAGE_WIDTH;
  const ny = seat.y / STAGE_HEIGHT;
  const rPctY = (seat.r / STAGE_HEIGHT) * 100;
  const left =
    nx < 0.3
      ? `${Math.max(1.5, nx * 100 - 2)}%`
      : nx > 0.7
        ? `${Math.min(98.5, nx * 100 + 2)}%`
        : `${nx * 100}%`;
  const tx = nx < 0.3 ? '0%' : nx > 0.7 ? '-100%' : '-50%';
  const below = ny < 0.48;
  const top = below
    ? `calc(${(ny * 100 + rPctY).toFixed(2)}% + 0.65rem)`
    : `calc(${(ny * 100 - rPctY).toFixed(2)}% - 0.65rem)`;
  const ty = below ? '0%' : '-100%';
  return { '--px': left, '--py': top, '--tx': tx, '--ty': ty };
}

export default function Hemicycle({ seats, total, factor, onGo }) {
  const [hoveredId, setHoveredId] = useState('');
  const [pinnedId, setPinnedId] = useState('');
  const closeTimer = useRef(null);
  const hoverTimer = useRef(null);

  useEffect(
    () => () => {
      clearTimeout(closeTimer.current);
      clearTimeout(hoverTimer.current);
    },
    [],
  );

  if (!seats.length) return <p className="cs-note">Sem eleitos registrados neste recorte.</p>;

  const positions = seatLayout(seats);
  const activeId = hoveredId || pinnedId;
  const activeSeat = positions.find((candidate) => candidate.id === activeId) || null;
  const knownSeats = positions.filter((candidate) => candidate.costRank != null);
  const lowestSeat = knownSeats[0] || null;
  const highestSeat = knownSeats.at(-1) || null;
  const presentTiers = ['low', 'mid-low', 'mid-high', 'high', 'zero', 'unknown'].filter((tier) =>
    positions.some((seat) => seat.tier === tier),
  );

  const cancelTimers = () => {
    clearTimeout(closeTimer.current);
    clearTimeout(hoverTimer.current);
  };

  const scheduleClose = () => {
    clearTimeout(hoverTimer.current);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setHoveredId('');
    }, 220);
  };

  const enterSeat = (id) => {
    clearTimeout(closeTimer.current);
    clearTimeout(hoverTimer.current);
    if (!activeId || activeId === id) {
      setHoveredId(id);
      return;
    }
    hoverTimer.current = setTimeout(() => {
      setHoveredId(id);
    }, 75);
  };

  return (
    <div
      className="cs-hemi"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          cancelTimers();
          setHoveredId('');
          setPinnedId('');
        }
      }}
    >
      <p className="cs-note cs-hemi-intro">
        Cadeiras ordenadas da menor despesa (à esquerda) à maior despesa (à direita). Passe o mouse
        ou clique em uma cadeira para inspecionar a candidatura e abrir sua prestação de contas.
      </p>

      <div className="cs-hemi-panel">
        <div className="cs-hemi-stage-wrap">
          <div
            className="cs-hemi-stage"
            role="group"
            aria-label="Plenário de candidaturas eleitas ordenado por custo de campanha nos extremos"
          >
            {positions.map((candidate, index) => {
              const isActive = activeSeat?.id === candidate.id;
              const expenseText = formatSeatExpense(candidate.gastos, factor);
              return (
                <button
                  key={candidate.id}
                  type="button"
                  className={`cs-seat-node is-${candidate.tier} ${isActive ? 'is-active' : ''}`}
                  style={{
                    '--i': index,
                    left: `${(candidate.x / STAGE_WIDTH) * 100}%`,
                    top: `${(candidate.y / STAGE_HEIGHT) * 100}%`,
                    width: `${((candidate.r * 2) / STAGE_WIDTH) * 100}%`,
                  }}
                  aria-pressed={pinnedId === candidate.id}
                  aria-label={`${candidate.nome} · ${candidate.partido || 'Sem sigla'} · ${expenseText}`}
                  onMouseEnter={() => enterSeat(candidate.id)}
                  onMouseLeave={scheduleClose}
                  onFocus={() => {
                    cancelTimers();
                    setHoveredId(candidate.id);
                  }}
                  onBlur={scheduleClose}
                  onClick={() => {
                    cancelTimers();
                    setPinnedId((prev) => (prev === candidate.id ? '' : candidate.id));
                    setHoveredId(candidate.id);
                  }}
                >
                  <SeatAvatar id={candidate.id} name={candidate.nome} />
                </button>
              );
            })}

            <div className="cs-hemi-center" aria-hidden="true">
              <strong>{int(total)}</strong>
              <span>{total === 1 ? 'cadeira eleita' : 'cadeiras eleitas'}</span>
              {seats.length < total && (
                <small>amostra de {int(seats.length)} nos extremos de custo</small>
              )}
            </div>
          </div>

          {activeSeat && (
            <div
              className="cs-seat-popover"
              style={popoverCoords(activeSeat)}
              role="dialog"
              aria-label={`Informações de ${activeSeat.nome}`}
              onMouseEnter={cancelTimers}
              onMouseLeave={scheduleClose}
              onFocusCapture={cancelTimers}
              onBlurCapture={scheduleClose}
            >
              {pinnedId === activeSeat.id && (
                <button
                  type="button"
                  className="cs-seat-close"
                  aria-label="Fechar cartão fixado"
                  onClick={() => {
                    cancelTimers();
                    setPinnedId('');
                    setHoveredId('');
                  }}
                >
                  ×
                </button>
              )}
              <div className="cs-seat-popover-head">
                <SeatAvatar id={activeSeat.id} name={activeSeat.nome} large />
                <div>
                  <h3>{activeSeat.nome}</h3>
                  <p>
                    {[
                      activeSeat.partido || 'Sem sigla',
                      activeSeat.cargo,
                      [activeSeat.municipio, activeSeat.uf].filter(Boolean).join(' / '),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <dl className="cs-seat-popover-metrics">
                <div>
                  <dt>Despesa declarada</dt>
                  <dd>{formatSeatExpense(activeSeat.gastos, factor)}</dd>
                </div>
                <div>
                  <dt>Votação nominal</dt>
                  <dd>{activeSeat.votos != null ? `${int(activeSeat.votos)} votos` : '—'}</dd>
                </div>
              </dl>
              <p className="cs-seat-popover-rank">{rankDescription(activeSeat)}</p>
              {onGo && (
                <div className="cs-seat-popover-actions">
                  <button
                    type="button"
                    className="is-primary"
                    onClick={() =>
                      onGo('campanhas', 'candidatura', 'dinheiro', {
                        candidaturaId: activeSeat.id,
                        pessoaId: '',
                      })
                    }
                  >
                    Abrir prestação de contas ↗
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onGo('candidatos', 'perfil', '', {
                        candidaturaId: activeSeat.id,
                        pessoaId: '',
                      })
                    }
                  >
                    Ficha do candidato ↗
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {knownSeats.length >= 2 && (
          <div className="cs-hemi-extremes" aria-label="Extremos de despesa no plenário">
            <div>
              <span>← Extremo de menor custo</span>
              <strong>{formatSeatExpense(lowestSeat.gastos, factor)}</strong>
              <small>
                {lowestSeat.nome} ({lowestSeat.partido || 'Sem sigla'})
              </small>
            </div>
            <div className="is-right">
              <span>Extremo de maior custo →</span>
              <strong>{formatSeatExpense(highestSeat.gastos, factor)}</strong>
              <small>
                {highestSeat.nome} ({highestSeat.partido || 'Sem sigla'})
              </small>
            </div>
          </div>
        )}

        {presentTiers.length > 1 && (
          <ul className="cs-hemi-legend" aria-label="Faixas de despesa das cadeiras">
            {presentTiers.map((tier) => (
              <li key={tier}>
                <i className={`cs-hemi-swatch is-${tier}`} aria-hidden="true" />
                {TIER_LABELS[tier]}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
