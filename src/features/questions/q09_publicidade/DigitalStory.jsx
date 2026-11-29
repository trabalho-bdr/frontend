import { useEffect, useId, useRef, useState } from 'react';
import { request } from '../../../data/client.js';
import Portrait from '../../../catalog/Portrait.jsx';
import { ALL_OFFICES } from '../../../components/exhibition/publicityScope.js';
import { digitalQuery, matrixUnits } from './digitalStory.js';
import './digital-story.css';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 2 });
const count = new Intl.NumberFormat('pt-BR');
const format = (formatter, value) => (Number.isFinite(value) ? formatter.format(value) : '—');
const office = (value) =>
  ALL_OFFICES.find(({ value: code }) => code === value)?.label ||
  value.toLocaleLowerCase('pt-BR').replace(/^./u, (letter) => letter.toUpperCase());

const statusLabels = {
  loading: 'Consultando o acervo…',
  unavailable: 'Ano indisponível',
  'not-contested': 'Cargo não disputado',
  incompatible: 'Fora do recorte municipal',
  empty: 'Sem registros no recorte',
  zero: 'Valor zero confirmado',
  'no-share': 'Sem base para calcular a participação',
  partial: 'Dados parciais',
  error: 'Falha de consulta',
};

function useReport(query, enabled) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const key = query + ':' + attempt;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    request('/bdr/q9/reportagem-telas?' + query, {
      signal: controller.signal,
      timeout: 180000,
    }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      },
      (error) => {
        if (controller.signal.aborted) return;
        const http = /^API (\d{3})$/.exec(error.message)?.[1];
        const message =
          http === '404'
            ? 'A API em execução não oferece a rota da reportagem.'
            : http
              ? `A consulta falhou (HTTP ${http}).`
              : error.name === 'AbortError'
                ? 'A consulta excedeu o tempo de espera.'
                : 'A API não retornou uma resposta válida.';
        setResult({ key, data: { status: 'error', message } });
      },
    );
    return () => controller.abort();
  }, [key, query, enabled]);

  return [
    result?.key === key ? result.data : { status: 'loading' },
    () => setAttempt((n) => n + 1),
    result !== null,
  ];
}

function useVisibleOnce(rootMargin = '0px') {
  const ref = useRef(null);
  const [visible, setVisible] = useState(() => !('IntersectionObserver' in globalThis));
  useEffect(() => {
    if (visible || !ref.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [rootMargin, visible]);
  return [ref, visible];
}

function Reveal({ children, className = '' }) {
  const [ref, visible] = useVisibleOnce();
  return (
    <div ref={ref} className={className} data-visible={visible}>
      {children}
    </div>
  );
}

function Phone() {
  return (
    <div className="q9-digital-device" aria-hidden="true">
      <div className="q9-digital-phone">
        <div className="q9-digital-camera" />
        <div className="q9-digital-feed">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="q9-digital-ad q9-digital-ad-first">
        <span>Patrocinado</span>
        <b />
        <i />
      </div>
      <div className="q9-digital-ad q9-digital-ad-second">
        <span>Patrocinado</span>
        <b />
        <i />
      </div>
    </div>
  );
}

function Matrix({ share, population, people = false }) {
  const matrix = matrixUnits(share, population);
  if (!matrix) return null;
  const { units, filled } = matrix;
  return (
    <div className={'q9-digital-matrix' + (people ? ' q9-digital-people' : '')} aria-hidden="true">
      {Array.from({ length: units }, (_, i) => (
        <span key={i} data-filled={i < filled} style={{ '--step': Math.min(i, 60) }}>
          {people && (
            <svg viewBox="0 0 16 16">
              <circle cx="8" cy="4" r="2.7" />
              <path d="M3 15v-2a5 5 0 1 1 10 0v2z" />
            </svg>
          )}
        </span>
      ))}
    </div>
  );
}

function Calendar({ data, retry }) {
  const [selection, setSelection] = useState(null);
  const cells = new Map(data.celulas?.map((cell) => [cell.cargo + cell.ano, cell]));
  const selected =
    cells.get(selection) ||
    data.celulas?.find((cell) => Number.isFinite(cell.participacao)) ||
    data.celulas?.[0];

  return (
    <section className="q9-digital-scene" aria-label="Calendário da disputa digital">
      <h3>O calendário da disputa digital</h3>
      <p>
        Participação no valor contratado em publicidade. A comparação amplia ano e cargo e mantém os
        filtros de território e partido. Os valores são nominais.
      </p>
      {statusLabels[data.status] && (
        <p role="status">{data.message || statusLabels[data.status]}</p>
      )}
      {data.status === 'error' && (
        <button type="button" onClick={retry}>
          Tentar novamente
        </button>
      )}
      {selected && (
        <Reveal>
          <div
            className="q9-digital-table-scroll"
            role="region"
            aria-label="Matriz de cargos e anos, com rolagem horizontal"
            tabIndex={0}
          >
            <div
              className="q9-digital-table"
              role="table"
              aria-label="Participação digital por cargo e ano"
            >
              <div role="row">
                <span role="columnheader">Cargo</span>
                {data.anos.map((year) => (
                  <span role="columnheader" key={year}>
                    {year}
                  </span>
                ))}
              </div>
              <div role="rowgroup">
                {data.cargos.map((cargo, index) => (
                  <div role="row" key={cargo} style={{ '--step': index }}>
                    <span role="rowheader">{office(cargo)}</span>
                    {data.anos.map((year) => {
                      const key = cargo + year;
                      const cell = cells.get(key);
                      const note = statusLabels[cell.status];
                      return (
                        <div role="cell" key={year}>
                          <button
                            type="button"
                            aria-pressed={selected === cell}
                            onClick={() => setSelection(key)}
                            style={{ '--share': cell.participacao ?? 0 }}
                            aria-label={[
                              office(cargo),
                              year,
                              format(percent, cell.participacao),
                              note,
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          >
                            <strong>{format(percent, cell.participacao)}</strong>
                            {note && <small>{note}</small>}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="q9-digital-cell-detail" aria-live="polite">
            <strong>
              {office(selected.cargo)} · {selected.ano}
            </strong>
            {statusLabels[selected.status] && <span>{statusLabels[selected.status]}</span>}
            {selected.com_valor != null && (
              <>
                <span>Digital contratado: {format(money, selected.digital)}</span>
                <span>Publicidade contratada: {format(money, selected.publicidade)}</span>
                <span>Candidaturas usuárias: {format(count, selected.usuarias)}</span>
                <span>
                  Com valores informados: {count.format(selected.com_valor)} de{' '}
                  {count.format(selected.candidaturas)}
                </span>
              </>
            )}
          </div>
        </Reveal>
      )}
    </section>
  );
}

function Ranking({ data, onGo }) {
  const maximum = data.ranking[0]?.valor || 1;
  return (
    <section className="q9-digital-scene">
      <h3>Quem mais investiu nas telas?</h3>
      {!data.ranking.length && (
        <p>Nenhuma candidatura com valor digital positivo nos dados consultados.</p>
      )}
      <Reveal>
        <ol className="q9-digital-ranking">
          {data.ranking.map((candidate, index) => (
            <li
              key={candidate.id_candidatura}
              style={{ '--step': index, '--share': candidate.valor / maximum }}
            >
              <span className="q9-digital-position" aria-label={candidate.posicao + 'º lugar'}>
                {candidate.posicao}º
              </span>
              <Portrait
                name={candidate.nome || ''}
                url={candidate.foto_url}
                photoYear={candidate.foto_ano}
              />
              <div className="q9-digital-candidate">
                <h4>{candidate.nome || 'Nome indisponível'}</h4>
                <p>
                  {[
                    office(candidate.cargo),
                    candidate.partido,
                    candidate.municipio,
                    candidate.uf,
                    candidate.ano,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <strong>{money.format(candidate.valor)}</strong>
                {candidate.publicidade > 0 && candidate.valor <= candidate.publicidade && (
                  <small>
                    {percent.format(candidate.valor / candidate.publicidade)} da publicidade
                    contratada da candidatura
                  </small>
                )}
                <span className="q9-digital-bar" aria-hidden="true">
                  <i />
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onGo('campanhas', 'candidatura', '', {
                      q1_candidaturaId: candidate.id_candidatura,
                    })
                  }
                >
                  Consultar despesas da candidatura
                </button>
              </div>
            </li>
          ))}
        </ol>
      </Reveal>
      {data.empatadas > 0 && (
        <p>
          Há {count.format(data.empatadas)} candidatura(s) com o mesmo valor da última ficha. A
          ordem entre empates segue o identificador da candidatura.
        </p>
      )}
    </section>
  );
}

export default function DigitalStory({ scope, onGo }) {
  const id = useId();
  const [section, near] = useVisibleOnce('1000px 0px');
  const [data, retry, scopeSettled] = useReport(digitalQuery(scope), near);
  const [calendar, retryCalendar] = useReport(digitalQuery(scope, true), near && scopeSettled);
  const adoption = data.com_valor && data.usuarias != null ? data.usuarias / data.com_valor : null;

  return (
    <section ref={section} className="q9-digital" aria-labelledby={id}>
      <Reveal>
        <header className="q9-digital-hero">
          <div>
            <span className="q9-digital-kicker">Questão 9 / Reportagem especial</span>
            <h2 id={id}>A democracia nas telas</h2>
            <p>
              Quanto da publicidade eleitoral contratada chegou às telas? A prestação de contas
              mostra quem declarou esses investimentos e quanto eles representam no recorte.
            </p>
            <p className="q9-digital-scope">
              {office(scope.cargo)} · {scope.ano}
              {scope.partido && ' · ' + scope.partido} · {scope.uf || 'CE, MA, MS, RJ, RN e RS'}
              {scope.municipioId && ' · Município selecionado'}
            </p>
            {statusLabels[data.status] && (
              <p role="status">{data.message || statusLabels[data.status]}</p>
            )}
            {data.status === 'error' && (
              <button type="button" onClick={retry}>
                Tentar novamente
              </button>
            )}
            {data.com_valor != null && (
              <dl className="q9-digital-stats">
                <div>
                  <dt>Contratado em publicidade digital</dt>
                  <dd>{format(money, data.digital)}</dd>
                </div>
                <div>
                  <dt>Do orçamento publicitário declarado</dt>
                  <dd>{format(percent, data.participacao)}</dd>
                </div>
                <div>
                  <dt>Candidaturas usuárias</dt>
                  <dd>{format(count, data.usuarias)}</dd>
                </div>
              </dl>
            )}
          </div>
          <Phone />
        </header>
      </Reveal>

      <section className="q9-digital-scene">
        <h3>Quantas campanhas chegaram às telas?</h3>
        {adoption == null ? (
          <p>Frequência indisponível para o recorte.</p>
        ) : (
          <Reveal className="q9-digital-split">
            <Matrix share={adoption} population={data.com_valor} people />
            <div>
              <strong className="q9-digital-number">{percent.format(adoption)}</strong>
              <p>
                {count.format(data.usuarias)} de {count.format(data.com_valor)} candidaturas com
                despesas de valor informado contrataram um valor líquido positivo em publicidade
                digital.
              </p>
              <small>
                {data.com_valor <= 100
                  ? 'Cada símbolo representa uma candidatura.'
                  : 'A matriz arredonda a proporção para 100 símbolos.'}
                {data.candidaturas > data.com_valor &&
                  ` O cadastro reúne ${count.format(data.candidaturas)} candidaturas no recorte.`}
              </small>
            </div>
          </Reveal>
        )}
      </section>

      <Calendar data={calendar} retry={retryCalendar} />
      {data.ranking && <Ranking data={data} onGo={onGo} />}
      <section className="q9-digital-scene">
        <h3>Quanto ficou com as cinco maiores?</h3>
        {data.concentracao == null ? (
          <p>Concentração indisponível para os valores informados.</p>
        ) : (
          <Reveal className="q9-digital-split">
            <Matrix share={data.concentracao} />
            <div>
              <strong className="q9-digital-number">{percent.format(data.concentracao)}</strong>
              <p>
                {money.format(data.maiores)} de {money.format(data.digital)} em publicidade digital
                contratada nos registros com valor do recorte.
              </p>
              <small>
                Cada ponto representa cerca de 1% do valor. A soma abrange até cinco candidaturas
                com valor positivo.
              </small>
            </div>
          </Reveal>
        )}
      </section>
    </section>
  );
}
