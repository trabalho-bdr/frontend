import { useId, useState } from 'react';
import SearchSelect from '../../../../catalog/SearchSelect.jsx';
import { amount, int, money, seatLayout } from './costStory.js';

export default function Hemicycle({ seats, total, factor, onGo, executive = false }) {
  const hatch = useId();
  const [picked, setPicked] = useState(() => (executive ? seats[0]?.id : ''));
  const positions = executive ? [] : seatLayout(seats);
  if (!seats.length) return <p className="cs-note">Sem eleitos registrados neste recorte.</p>;
  const seat = seats.find((candidate) => candidate.id === picked);
  return (
    <div className="cs-hemi">
      <p className="cs-quorum">
        {int(seats.length)} de {int(total)} eleitos registrados. Seleção pela maior votação nominal,
        com desempate pelo identificador da candidatura.
        {!executive && ' Assentos agrupados por partido.'}
      </p>
      {executive ? (
        <SearchSelect
          label="Candidatura eleita"
          value={picked}
          onChange={setPicked}
          options={seats.map((row) => ({
            value: row.id,
            label: [row.nome, row.municipio, row.uf].filter(Boolean).join(' · '),
          }))}
        />
      ) : (
        <>
          <svg
            viewBox="0 0 600 310"
            role="group"
            aria-label="Hemiciclo interativo de eleitos registrados"
          >
            <defs>
              <pattern
                id={hatch}
                width="5"
                height="5"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="5" height="5" fill="var(--cs-card)" />
                <path d="M0 0v5" stroke="var(--cs-mute)" />
              </pattern>
            </defs>
            {positions.map((candidate, index) => {
              const state =
                candidate.gastos == null
                  ? 'Despesa ausente'
                  : candidate.gastos === 0
                    ? 'Zero declarado'
                    : 'Despesa informada';
              return (
                <circle
                  key={candidate.id}
                  className="cs-seat"
                  style={{ '--i': index }}
                  cx={candidate.x}
                  cy={candidate.y}
                  r="11"
                  fill={
                    candidate.gastos == null
                      ? `url(#${hatch})`
                      : candidate.gastos === 0
                        ? 'var(--cs-card)'
                        : 'var(--cs-green)'
                  }
                  tabIndex={0}
                  role="button"
                  aria-pressed={picked === candidate.id}
                  aria-label={`${candidate.nome} · ${candidate.partido || 'Sem sigla'} · ${state}`}
                  onClick={() => setPicked(candidate.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setPicked(candidate.id);
                    }
                  }}
                />
              );
            })}
          </svg>
          <p className="cs-note">
            Preenchido: despesa informada. Contorno: zero declarado. Listrado: despesa ausente. O
            tamanho é igual para todos os assentos.
          </p>
        </>
      )}
      <div className="cs-seat-details" aria-live="polite">
        {seat ? (
          <>
            <img
              key={seat.id}
              src={`/api/catalogo/fotos/${encodeURIComponent(seat.id)}`}
              alt={`Fotografia eleitoral de ${seat.nome}`}
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
            <div>
              <h3>{seat.nome}</h3>
              <p>
                {seat.cargo} · {seat.partido || 'Sem sigla'} ·{' '}
                {[seat.municipio, seat.uf].filter(Boolean).join(' / ')}
              </p>
              <p>
                {int(seat.votos)} votos · Despesa declarada {money(amount(seat.gastos, factor))}
              </p>
              <button
                type="button"
                onClick={() =>
                  onGo('campanhas', 'candidatura', 'dinheiro', {
                    candidaturaId: seat.id,
                    pessoaId: '',
                  })
                }
              >
                Abrir prestação de contas
              </button>
            </div>
          </>
        ) : (
          <p>Selecione um assento para abrir a ficha eleitoral.</p>
        )}
      </div>
    </div>
  );
}
