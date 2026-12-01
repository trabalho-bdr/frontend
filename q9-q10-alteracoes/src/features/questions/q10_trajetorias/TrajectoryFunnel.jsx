import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { GROUPS, STEPS, filledCount, headlineFor, isUsable, remaining } from './funnel.js';
import './trajectory-funnel.css';

const people = (value) => Number(value || 0).toLocaleString('pt-BR');

function Crowd({ porCem, tone, label }) {
  const filled = filledCount(porCem);
  return (
    <svg
      className={'tf-crowd tf-' + tone}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${label}: ${filled} de cada 100 seguem disputando`}
    >
      {Array.from({ length: 100 }, (_, i) => {
        const col = i % 10;
        const row = Math.floor(i / 10);
        // Preenche de baixo para cima, para o "nível" subir como um termômetro.
        const on = 99 - i < filled;
        return (
          <g
            key={i}
            className={on ? 'tf-on' : 'tf-off'}
            transform={`translate(${col * 10 + 5} ${row * 10 + 5})`}
          >
            <circle cy="-2.3" r="1.9" />
            <path d="M-2.9 3.6v-2.2a2.9 2.9 0 0 1 5.8 0v2.2z" />
          </g>
        );
      })}
    </svg>
  );
}

export default function TrajectoryFunnel() {
  const [state, setState] = useState({ status: 'loading' });
  const [passo, setPasso] = useState(2);

  useEffect(() => {
    const ac = new AbortController();
    request('/bdr/q10/funil', { signal: ac.signal, timeout: 90000 })
      .then((data) => {
        if (!ac.signal.aborted)
          setState(isUsable(data) ? { status: 'ok', data } : { status: 'empty' });
      })
      .catch(() => {
        if (!ac.signal.aborted) setState({ status: 'error' });
      });
    return () => ac.abort();
  }, []);

  if (state.status !== 'ok')
    return (
      <section className="tf" aria-live="polite">
        <p className="tf-empty">
          {state.status === 'loading'
            ? 'Contando quem voltou a se candidatar…'
            : state.status === 'empty'
              ? 'O acervo não tem estreantes suficientes para montar este funil.'
              : 'A consulta não respondeu. Nenhuma conclusão foi preenchida.'}
        </p>
      </section>
    );

  const { data } = state;
  return (
    <section className="tf" aria-labelledby="tf-title">
      <h3 id="tf-title" className="tf-title">
        {headlineFor(data, passo)}
      </h3>
      <p className="tf-note">
        Cada figura é uma pessoa de cada 100 que se candidataram pela primeira vez entre{' '}
        {data.estreia_de} e {data.estreia_ate}. Figura cheia: seguiu disputando.
      </p>

      <div className="tf-steps" role="group" aria-label="Quantas eleições depois">
        {STEPS.map((s) => (
          <button
            key={s.passo}
            type="button"
            className={s.passo === passo ? 'is-on' : ''}
            aria-pressed={s.passo === passo}
            onClick={() => setPasso(s.passo)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="tf-pair">
        {GROUPS.map((g) => {
          const group = data.grupos[g.id];
          const value = remaining(group, passo);
          return (
            <figure key={g.id} className="tf-fig">
              <figcaption>
                <strong>{g.label}</strong>
                <span>{people(group.pessoas)} pessoas</span>
              </figcaption>
              <Crowd porCem={value} tone={g.tone} label={g.label} />
              <p className="tf-count">
                <b>{filledCount(value)}</b> de 100 chegam à {STEPS.find((s) => s.passo === passo).label}
              </p>
            </figure>
          );
        })}
      </div>

      <p className="tf-caveat">
        Isto descreve o que aconteceu, não prova causa: quem vence costuma ter estrutura para tentar
        de novo, e isso faz parte do resultado.
      </p>
      <details className="tf-method">
        <summary>Como foi calculado</summary>
        <p>{data.metodo}</p>
        <ul>
          {data.limites.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
