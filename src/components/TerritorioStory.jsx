import { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { request } from '../data/client.js';
import { states } from '../data/catalog.js';
import { candidateContext } from '../catalog/logic.js';
import { partyColors, partyStyle } from '../catalog/partyColors.js';
import { COVERAGE, municipalityId, prepareGeography } from '../atlas/geography.js';
import {
  alluvialPartyLayout,
  buildAbstentionTimeline,
  crossProfileMatrix,
  groupGovernorsByState,
  known,
  partyProfiles,
  officeVoteSummary,
  profileBand,
  rankMunicipalities,
  stateTurnoutStickers,
  topPartiesByBand,
  turnoutComparison,
  turnoutGroups,
} from '../data/territorioStory.js';
import './territorio-story.css';

const UFS = states.map((s) => s.uf);
const RANK_PAGE_SIZE = 10;
const MUNICIPAL_YEARS = [2024, 2020, 2016, 2012, 2008, 2004];
const GENERAL_YEARS = [2022, 2018, 2014, 2010, 2006, 2002];
const ALL_YEARS = [2024, 2022, 2020, 2018, 2016, 2014, 2012, 2010, 2008, 2006, 2004, 2002];

const OFFICES_BY_CYCLE = {
  municipal: [
    ['VEREADOR', 'Vereador'],
    ['PREFEITO', 'Prefeito'],
  ],
  geral: [
    ['DEPUTADO FEDERAL', 'Deputado federal'],
    ['DEPUTADO ESTADUAL', 'Deputado estadual'],
    ['GOVERNADOR', 'Governador'],
    ['SENADOR', 'Senador'],
  ],
};

const officesForYear = (y) =>
  MUNICIPAL_YEARS.includes(Number(y)) ? OFFICES_BY_CYCLE.municipal : OFFICES_BY_CYCLE.geral;

const BAND_TITLES = {
  populacao: [
    ['Cidades pequenas', 'Até 20 mil moradores'],
    ['Cidades médias', 'De 20 a 100 mil moradores'],
    ['Grandes cidades', 'Mais de 100 mil moradores'],
  ],
  pib_pc: [
    ['Menor PIB por pessoa', 'Abaixo de R$ 20 mil'],
    ['PIB intermediário', 'De R$ 20 mil a R$ 50 mil'],
    ['Maior PIB por pessoa', 'Acima de R$ 50 mil'],
  ],
  idhm: [
    ['Menor IDHM', 'Abaixo de 0,600'],
    ['IDHM médio', 'De 0,600 a 0,699'],
    ['Maior IDHM', 'A partir de 0,700'],
  ],
};

const BAND_LINE_COLORS = ['#176b50', '#174a8b', '#c85a32'];
const MAP_PALETTE = ['#e6dec8', '#b8d4cc', '#67a395', '#287265', '#13463d'];
const WAFFLE_CELLS = Array.from({ length: 100 }, (_, i) => i);
const geoCache = new Map();

const num = (n, digits = 0) =>
  known(n)
    ? n.toLocaleString('pt-BR', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : '—';

const pct = (n, digits = 1) => (known(n) ? `${num(n, digits)}%` : 'Sem dado');

const compact = (n) => {
  if (!known(n)) return '—';
  if (Math.abs(n) >= 1e6) return `${num(n / 1e6, 1)} mi`;
  if (Math.abs(n) >= 1e4) return `${Math.round(n / 1e3).toLocaleString('pt-BR')} mil`;
  return num(n, 0);
};

const signedInt = (n) => {
  if (!known(n)) return '';
  if (n > 0) return `+${num(n)}`;
  return num(n);
};

const stateName = (uf) => states.find((s) => s.uf === uf)?.nome || uf;

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function useRead(path, params, revision, enabled = true) {
  const query = new URLSearchParams(params).toString();
  const key = `${path}?${query}`;
  const [state, setState] = useState({});
  useEffect(() => {
    if (!enabled) return;
    const ac = new AbortController();
    setState({ key, loading: true });
    request(key, { signal: ac.signal, timeout: 90000 })
      .then((data) => {
        if (!ac.signal.aborted) setState({ key, data });
      })
      .catch(() => {
        if (!ac.signal.aborted) setState({ key, error: true });
      });
    return () => ac.abort();
  }, [key, revision, enabled]);
  return enabled ? (state.key === key ? state : { loading: true }) : {};
}

function Status({ query, retry, label = 'Carregando dados municipais...' }) {
  if (query.loading)
    return (
      <p className="tr-status" role="status">
        {label}
      </p>
    );
  if (query.error)
    return (
      <p className="tr-status is-error" role="alert">
        Não foi possível carregar agora.{' '}
        <button type="button" onClick={retry}>
          Tentar novamente
        </button>
      </p>
    );
  return null;
}

function MetricSwitch({ value, onChange }) {
  return (
    <div className="tr-seg" role="tablist" aria-label="Recorte socioeconômico">
      {[
        ['populacao', 'População'],
        ['pib_pc', 'PIB por pessoa'],
        ['idhm', 'IDHM'],
      ].map(([k, label]) => (
        <button
          type="button"
          role="tab"
          key={k}
          aria-selected={value === k}
          onClick={() => onChange(k)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/* ───────────── 1. GRADE DE 100 ELEITORES (WAFFLE 10×10) + PÓDIO DE COLUNAS ───────────── */

function VoterWaffle({ abstencao, label }) {
  const absentCount = known(abstencao) ? Math.max(0, Math.min(100, Math.round(abstencao))) : 0;
  return (
    <div className="tr-waffle-wrap">
      <svg
        viewBox="0 0 136 136"
        className="tr-waffle-svg"
        role="img"
        aria-label={`${label}: de cada 100 eleitores, cerca de ${absentCount} faltaram e ${100 - absentCount} votaram`}
      >
        {WAFFLE_CELLS.map((idx) => {
          const col = idx % 10;
          const row = Math.floor(idx / 10);
          const isAbsent = idx < absentCount;
          return (
            <rect
              key={idx}
              x={col * 13.6 + 1}
              y={row * 13.6 + 1}
              width="10.8"
              height="10.8"
              rx="2"
              className={isAbsent ? 'tr-wf-absent' : 'tr-wf-voted'}
            />
          );
        })}
      </svg>
      <div className="tr-waffle-copy">
        <strong>{pct(abstencao)}</strong>
        <span>faltaram às urnas</span>
        <small>
          <b>{absentCount} em cada 100</b> eleitores não votaram
        </small>
      </div>
    </div>
  );
}

export function TerritoryOverview({
  activeRows,
  before22,
  after24,
  year,
  onYear,
  metric,
  onMetric,
  bandLeaders,
  onPickParty,
  guided = false,
}) {
  const comparison = useMemo(() => turnoutComparison(before22, after24), [before22, after24]);
  const groups = useMemo(() => turnoutGroups(activeRows, metric), [activeRows, metric]);
  const titles = BAND_TITLES[metric] || BAND_TITLES.populacao;

  const maxLeaderPct = useMemo(
    () => Math.max(15, ...bandLeaders.flatMap((b) => (b?.leaders || []).map((l) => l.value || 0))),
    [bandLeaders],
  );

  return (
    <section
      className="tr-overview"
      id="tr-perfis"
      aria-label="Comparação das três faixas municipais"
    >
      {guided && (
        <header className="tr-section-head">
          <div>
            <h2>Em 2024, o porte separou as taxas</h2>
            <p>Abstenção e partidos mais votados para vereador.</p>
          </div>
        </header>
      )}
      <div className="tr-toolbar">
        {!guided && (
          <div className="tr-toolbar-left">
            <label className="tr-inline-select">
              <span>Eleição:</span>
              <select
                className="tr-select"
                value={year}
                onChange={(e) => onYear(Number(e.target.value))}
              >
                {ALL_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y} ({MUNICIPAL_YEARS.includes(y) ? 'Municipal' : 'Geral'})
                  </option>
                ))}
              </select>
            </label>

            <MetricSwitch value={metric} onChange={onMetric} />
          </div>
        )}

        <div className="tr-waffle-key" aria-hidden="true">
          <span>
            <i className="is-absent" /> Faltou
          </span>
          <span>
            <i className="is-voted" /> Votou (cada bloco = 1% dos eleitores)
          </span>
        </div>
      </div>

      <div className="tr-columns-three">
        {groups.map((g, idx) => {
          const [heading, subtitle] = titles[idx] || [g.label, ''];
          const topParties = bandLeaders[idx]?.leaders || [];

          return (
            <article className="tr-band-col" key={g.label}>
              <header className="tr-band-head">
                <div>
                  <h2>{heading}</h2>
                  <p>{subtitle}</p>
                </div>
                <span className="tr-count">{num(g.n)} cidades</span>
              </header>

              <VoterWaffle abstencao={g.value} label={heading} />

              {topParties.length > 0 && (
                <div className="tr-podium-block">
                  <span className="tr-caption">3 partidos mais votados ({year})</span>
                  <div className="tr-podium-cols">
                    {topParties.map((p, pIdx) => {
                      const colH = Math.max(26, Math.round((p.value / maxLeaderPct) * 64));
                      return (
                        <button
                          type="button"
                          key={p.party}
                          className="tr-podium-btn"
                          style={partyStyle(p.party)}
                          onClick={() => onPickParty(p.party)}
                        >
                          <span className="tr-pod-val">{pct(p.value, 1)}</span>
                          <span
                            className="tr-pod-pillar"
                            style={{ height: `${colH}px` }}
                            aria-hidden="true"
                          >
                            <b>{p.party}</b>
                          </span>
                          <small className="tr-pod-rank">{pIdx + 1}º lugar</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {comparison.n > 0 && (
        <p className="tr-summary-line">
          <b>Recorte recente (2022 a 2024):</b> a abstenção diminuiu em{' '}
          <b>{num(comparison.down)}</b> das <b>{num(comparison.n)}</b> cidades, mas cresceu nas
          metrópoles — levando o total do eleitorado de <b>{pct(comparison.before)}</b> para{' '}
          <b>{pct(comparison.after)}</b>.
        </p>
      )}
    </section>
  );
}

/* ───────── 2. TRAJETÓRIA HISTÓRICA (2002–2024) & QUEM ESTÁ NO PODER ───────── */

function OfficeSnapshot({ year, cargo, label, revision, onPick, retry }) {
  const query = useRead(
    '/pesquisa/3/partidos-perfil',
    { ano: year, cargo, uf: '', metric: 'populacao', porte: '' },
    revision,
  );
  const summary = useMemo(() => officeVoteSummary(query.data?.rows || []), [query.data]);
  const leaders = summary.parties.slice(0, 3);
  return (
    <div className="tr-ballot-office">
      <button
        className="tr-office-pick"
        onClick={() => onPick(year, cargo)}
        aria-label={`Explorar ${label}, eleição de ${year}`}
      >
        <strong>{label}</strong>
        <span aria-hidden="true">↗</span>
      </button>
      <Status query={query} retry={retry} label="Consultando votação…" />
      {query.data &&
        (summary.total > 0 ? (
          <>
            <div
              className="tr-office-votebar"
              role="img"
              aria-label={`Votos válidos para ${label}: ${leaders.map((p) => `${p.party} ${pct(p.share)}`).join(', ')}; demais partidos ${pct(100 - leaders.reduce((s, p) => s + p.share, 0))}`}
            >
              {leaders.map((p) => (
                <i
                  key={p.party}
                  style={{
                    width: `${p.share}%`,
                    background: partyColors[p.party] || 'var(--tr-blue)',
                  }}
                />
              ))}
            </div>
            <div className="tr-office-parties">
              {leaders.map((p) => (
                <span key={p.party}>
                  <i
                    style={{ background: partyColors[p.party] || 'var(--tr-blue)' }}
                    aria-hidden="true"
                  />
                  <b>{p.party}</b> {pct(p.share)}
                </span>
              ))}
            </div>
            <small>
              {compact(summary.total)} votos válidos / {num(summary.municipalities)} municípios
            </small>
          </>
        ) : (
          <small>Sem votação disponível neste cargo e ano.</small>
        ))}
    </div>
  );
}

export function GeneralTrajectory({ query, retry, revision = 0, onPickOffice = () => {} }) {
  const rows = (query.data?.abstencao_geral || []).filter((r) => known(r.abstencao));
  const max = Math.max(10, Math.ceil(Math.max(0, ...rows.map((r) => r.abstencao)) / 10) * 10);
  return (
    <section
      className="tr-section tr-general"
      id="tr-trajetoria"
      aria-labelledby="tr-general-title"
    >
      <header className="tr-section-head">
        <div>
          <h2 id="tr-general-title">Quem faltou. Como os votos se dividiram.</h2>
          <p>Os seis estados, antes de escolher um recorte.</p>
        </div>
      </header>
      <Status query={query} retry={retry} label="Carregando trajetória…" />
      {query.data && (
        <div className="tr-split">
          {[
            ['geral', 'Gerais'],
            ['municipal', 'Municipais'],
          ].map(([cycle, label]) => {
            const points = rows
              .filter((r) =>
                (cycle === 'municipal' ? MUNICIPAL_YEARS : GENERAL_YEARS).includes(r.ano),
              )
              .sort((a, b) => a.ano - b.ano);
            const start = points[0],
              end = points.at(-1);
            const x = (r) =>
              points.length < 2 ? 230 : 48 + ((r.ano - start.ano) / (end.ano - start.ano)) * 370;
            const y = (r) => 204 - (r.abstencao / max) * 170;
            const path = points
              .map((r, i) => `${i && r.ano - points[i - 1].ano === 4 ? 'L' : 'M'} ${x(r)} ${y(r)}`)
              .join(' ');
            return (
              <article className="tr-general-cycle" key={cycle}>
                <header className="tr-election-heading">
                  <span>{end?.ano || 'Sem ano'}</span>
                  <h3>Eleições {label.toLowerCase()}</h3>
                </header>
                {points.length ? (
                  <>
                    {points.length > 1 ? (
                      <svg
                        viewBox="0 0 470 244"
                        className="tr-chart-svg"
                        role="img"
                        aria-label={`Abstenção nas eleições ${label.toLowerCase()}, ${points.map((r) => `${r.ano}: ${pct(r.abstencao)}`).join('; ')}`}
                      >
                        {[0, max / 2, max].map((v) => (
                          <g key={v}>
                            <line
                              x1="44"
                              x2="430"
                              y1={204 - (v / max) * 170}
                              y2={204 - (v / max) * 170}
                              className="tr-grid-line"
                            />
                            <text
                              x="38"
                              y={208 - (v / max) * 170}
                              textAnchor="end"
                              className="tr-grid-label"
                            >
                              {num(v)}%
                            </text>
                          </g>
                        ))}
                        <path
                          d={path}
                          fill="none"
                          stroke={cycle === 'municipal' ? 'var(--tr-green)' : 'var(--tr-blue)'}
                          strokeWidth="3"
                        />
                        {points.map((r) => (
                          <g key={r.ano}>
                            <circle
                              cx={x(r)}
                              cy={y(r)}
                              r="4.5"
                              fill={cycle === 'municipal' ? 'var(--tr-green)' : 'var(--tr-blue)'}
                            >
                              <title>
                                {r.ano}: {pct(r.abstencao)} / {num(r.municipios)} municípios
                              </title>
                            </circle>
                            <text x={x(r)} y="229" textAnchor="middle" className="tr-grid-label">
                              {r.ano}
                            </text>
                          </g>
                        ))}
                      </svg>
                    ) : (
                      <div className="tr-election-turnout">
                        <svg
                          viewBox="0 0 100 100"
                          role="img"
                          aria-label={`${pct(start.abstencao)} dos eleitores aptos não votaram em ${start.ano}`}
                        >
                          <circle
                            cx="50"
                            cy="50"
                            r="39"
                            fill="none"
                            stroke="var(--tr-voted)"
                            strokeWidth="10"
                          />
                          <circle
                            cx="50"
                            cy="50"
                            r="39"
                            fill="none"
                            stroke="var(--tr-terracotta)"
                            strokeWidth="10"
                            strokeDasharray={`${start.abstencao * 2.45044} 245.044`}
                            transform="rotate(-90 50 50)"
                          />
                          <text x="50" y="54" textAnchor="middle" className="tr-turnout-number">
                            {pct(start.abstencao)}
                          </text>
                        </svg>
                        <div>
                          <strong>não votaram</strong>
                          <span>{pct(100 - start.abstencao)} compareceram</span>
                        </div>
                      </div>
                    )}
                    {points.length > 1 && (
                      <p className="tr-general-reading">
                        <b>
                          {start.ano}: {pct(start.abstencao)}
                        </b>
                        {points.length > 1 && (
                          <>
                            {' '}
                            →{' '}
                            <b>
                              {end.ano}: {pct(end.abstencao)}
                            </b>
                          </>
                        )}
                      </p>
                    )}
                    <small>
                      {points.length === 1
                        ? 'Um ano disponível neste ciclo.'
                        : `${points.length} eleições disponíveis.`}{' '}
                      {num(end.municipios)} municípios no último ano.
                    </small>
                    <div className="tr-election-offices">
                      <p className="tr-ballot-caption">Votação por cargo</p>
                      {OFFICES_BY_CYCLE[cycle].map(([cargo, officeLabel]) => (
                        <OfficeSnapshot
                          key={cargo}
                          year={end.ano}
                          cargo={cargo}
                          label={officeLabel}
                          revision={revision}
                          retry={retry}
                          onPick={onPickOffice}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="tr-empty">Sem registros neste ciclo.</p>
                )}
              </article>
            );
          })}
        </div>
      )}
      <p className="tr-footnote">
        Barras: três partidos mais votados; cinza: demais partidos. Votação do primeiro turno.{' '}
        {rows.length > 0 && `Abstenção disponível: ${rows.map((r) => r.ano).join(' e ')}. `}Taxas
        ponderadas pelo eleitorado apto. Ciclos eleitorais distintos; turno não identificado na
        base.
      </p>
    </section>
  );
}

function HistoricalPowerSection({
  uf,
  onUf,
  porte,
  onPorte,
  metric,
  onMetric,
  revision,
  onOpenCandidate,
  onPickParty,
  onRetry,
}) {
  const [cycle, setCycle] = useState('municipal');
  const [powerOffice, setPowerOffice] = useState('PREFEITO');

  const histQuery = useRead(
    '/pesquisa/3/historico',
    { uf, metric, porte, cargo: powerOffice },
    revision,
  );
  const data = histQuery.data;

  const timeline = useMemo(
    () => buildAbstentionTimeline(data?.abstencao_serie || [], data?.abstencao_geral || [], cycle),
    [data, cycle],
  );

  const governorsByState = useMemo(
    () => groupGovernorsByState(data?.governadores || [], uf ? [uf] : UFS),
    [data, uf],
  );

  const bandTitles = (BAND_TITLES[metric] || BAND_TITLES.populacao).map((t) => t[0]);
  const powerList = (data?.poder_partidos || []).slice(0, 8);
  const maxPower = Math.max(
    1,
    ...powerList.flatMap((p) => (p.por_ano || []).map((pt) => pt.eleitos || 0)),
  );

  const years = timeline.years;
  const xForIdx = (i) => (years.length <= 1 ? 240 : 44 + (i / (years.length - 1)) * 356);

  const allVals = timeline.bands.flatMap((b) => b.points.map((p) => p.value)).filter(known);
  const minY = allVals.length ? Math.max(0, Math.floor(Math.min(...allVals) / 5) * 5 - 2) : 8;
  const maxY = allVals.length ? Math.ceil(Math.max(...allVals) / 5) * 5 + 2 : 32;
  const ySpan = Math.max(8, maxY - minY);
  const yForVal = (v) => 222 - ((v - minY) / ySpan) * 184;

  const officeUnit =
    powerOffice === 'PREFEITO'
      ? 'prefeituras'
      : powerOffice === 'VEREADOR'
        ? 'vereadores'
        : 'eleitos';

  return (
    <section className="tr-section" id="tr-historico-recorte">
      <header className="tr-section-head">
        <div>
          <h2>Trajetória no recorte</h2>
          <p>Abstenção e resultados eleitorais por estado e perfil municipal.</p>
        </div>
      </header>

      <div className="tr-controls-row">
        <MetricSwitch value={metric} onChange={onMetric} />

        <select
          className="tr-select"
          value={uf}
          onChange={(e) => onUf(e.target.value)}
          aria-label="Filtrar estado na trajetória"
        >
          <option value="">Todos os 6 estados</option>
          {states.map((s) => (
            <option key={s.uf} value={s.uf}>
              {s.nome}
            </option>
          ))}
        </select>

        <select
          className="tr-select"
          value={porte}
          onChange={(e) => onPorte(e.target.value)}
          aria-label="Filtrar porte municipal na trajetória"
        >
          <option value="">Todos os portes</option>
          <option value="0">Pequenas (até 20 mil)</option>
          <option value="1">Médias (20 a 100 mil)</option>
          <option value="2">Grandes (mais de 100 mil)</option>
        </select>
      </div>

      <Status
        query={histQuery}
        retry={onRetry}
        label="Carregando trajetória histórica 2002–2024..."
      />

      {data && (
        <>
          <div className="tr-split">
            {/* Coluna Esquerda: Linha do Tempo da Abstenção 2002–2024 */}
            <div className="tr-col">
              <header className="tr-col-head">
                <div>
                  <h3>Abstenção por perfil</h3>
                  <p>Registros disponíveis no ciclo escolhido.</p>
                </div>
                <div className="tr-seg" role="tablist" aria-label="Ciclo eleitoral">
                  {[
                    ['municipal', 'Municipais'],
                    ['geral', 'Gerais'],
                  ].map(([k, lbl]) => (
                    <button
                      type="button"
                      role="tab"
                      key={k}
                      aria-selected={cycle === k}
                      onClick={() => setCycle(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </header>

              {years.length > 0 && (
                <>
                  <svg
                    viewBox="0 0 510 252"
                    className="tr-chart-svg"
                    role="img"
                    aria-label="Abstenção nos anos disponíveis nas três faixas municipais"
                  >
                    {[minY, Math.round((minY + maxY) / 2), maxY].map((tick) => {
                      const ty = yForVal(tick);
                      return (
                        <g key={tick}>
                          <line x1="38" y1={ty} x2="408" y2={ty} className="tr-grid-line" />
                          <text x="32" y={ty + 4} textAnchor="end" className="tr-grid-label">
                            {tick}%
                          </text>
                        </g>
                      );
                    })}

                    {years.map((y, idx) => {
                      const x = xForIdx(idx);
                      const showLabel =
                        years.length <= 7 || idx % 2 === 0 || idx === years.length - 1;
                      return (
                        <g key={y}>
                          <line x1={x} y1="34" x2={x} y2="222" className="tr-grid-line" />
                          {showLabel && (
                            <text x={x} y="240" textAnchor="middle" className="tr-grid-label">
                              {y}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {timeline.bands.map((b, bIdx) => {
                      const valid = b.points
                        .map((pt, i) => ({
                          ...pt,
                          x: xForIdx(i),
                          y: known(pt.value) ? yForVal(pt.value) : null,
                        }))
                        .filter((pt) => pt.y !== null);
                      if (!valid.length) return null;
                      const d = valid
                        .map(
                          (pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
                        )
                        .join(' ');
                      const lastPt = valid.at(-1);
                      const color = BAND_LINE_COLORS[bIdx];

                      return (
                        <g key={b.band}>
                          <path
                            d={d}
                            fill="none"
                            stroke={color}
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {valid.map((pt) => (
                            <circle
                              key={pt.ano}
                              cx={pt.x}
                              cy={pt.y}
                              r="3.8"
                              fill={color}
                              className="tr-line-dot"
                            >
                              <title>
                                {bandTitles[bIdx]} ({pt.ano}): {pct(pt.value)}
                              </title>
                            </circle>
                          ))}
                          <text x="416" y={lastPt.y + 4} fill={color} className="tr-line-endlabel">
                            {pct(lastPt.value)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  <div className="tr-band-trends">
                    {timeline.bands.map((b, bIdx) => {
                      if (!b.first || !b.last) return null;
                      const grew = b.delta !== null && b.delta > 0.2;
                      const fell = b.delta !== null && b.delta < -0.2;
                      return (
                        <div className="tr-trend-chip" key={b.band}>
                          <span className="tr-trend-head">
                            <i style={{ background: BAND_LINE_COLORS[bIdx] }} aria-hidden="true" />
                            <strong>{bandTitles[bIdx]}</strong>
                          </span>
                          <small>
                            {b.first.ano === b.last.ano ? (
                              `${b.last.ano}: ${pct(b.last.value)}`
                            ) : (
                              <>
                                {b.first.ano}: {pct(b.first.value)} → {b.last.ano}:{' '}
                                <b>{pct(b.last.value)}</b>{' '}
                                <em className={grew ? 'is-up' : fell ? 'is-down' : ''}>
                                  ({grew ? 'cresceu' : fell ? 'diminuiu' : 'estável'})
                                </em>
                              </>
                            )}
                          </small>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Coluna Direita: Balanço de Poder dos Partidos (Quem Cresceu ou Diminuiu) */}
            <div className="tr-col tr-col-ruled">
              <header className="tr-col-head">
                <div>
                  <h3>
                    Partidos no poder ({data.ano_inicial_poder || 2002}–
                    {data.ano_atual_poder || 2024})
                  </h3>
                  <p>Eleitos por partido; comparação com a eleição anterior.</p>
                </div>

                <div className="tr-seg" role="tablist" aria-label="Cargo no poder">
                  {[
                    ['PREFEITO', 'Prefeituras'],
                    ['VEREADOR', 'Vereadores'],
                    ['DEPUTADO FEDERAL', 'Dep. federal'],
                  ].map(([val, lbl]) => (
                    <button
                      type="button"
                      role="tab"
                      key={val}
                      aria-selected={powerOffice === val}
                      onClick={() => setPowerOffice(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </header>

              {powerList.length > 0 ? (
                <ul className="tr-power-list">
                  {powerList.map((item) => {
                    const grew = item.tendencia === 'cresceu';
                    const fell = item.tendencia === 'diminuiu';
                    const [g0, g1, g2] = item.grupos_atual || [0, 0, 0];

                    return (
                      <li key={item.partido} className="tr-power-row">
                        <button
                          type="button"
                          className="tr-power-btn"
                          style={partyStyle(item.sigla_cor)}
                          onClick={() => onPickParty(item.sigla_cor)}
                        >
                          <div className="tr-power-main">
                            <span className="tr-party-mini">{item.partido}</span>
                            <div>
                              <strong>
                                {num(item.atual)} {officeUnit} em {data.ano_atual_poder}
                              </strong>
                              <small>
                                {data.ano_inicial_poder}: {num(item.inicial)} | Pequenas: {num(g0)},
                                Médias: {num(g1)}, Grandes: {num(g2)}
                              </small>
                            </div>
                          </div>

                          <div className="tr-power-right">
                            <div
                              className="tr-mini-spark"
                              aria-label={`Evolução de ${item.partido} entre ${data.ano_inicial_poder} e ${data.ano_atual_poder}`}
                            >
                              {item.por_ano.map((pt) => {
                                const h = Math.max(3, Math.round((pt.eleitos / maxPower) * 26));
                                return (
                                  <i
                                    key={pt.ano}
                                    style={{ height: `${h}px` }}
                                    title={`${pt.ano}: ${num(pt.eleitos)}`}
                                  />
                                );
                              })}
                            </div>

                            {item.delta_recente !== null && (
                              <span
                                className={
                                  grew
                                    ? 'tr-delta-badge is-grew'
                                    : fell
                                      ? 'tr-delta-badge is-fell'
                                      : 'tr-delta-badge'
                                }
                              >
                                {grew
                                  ? `Cresceu (${signedInt(item.delta_recente)})`
                                  : fell
                                    ? `Diminuiu (${signedInt(item.delta_recente)})`
                                    : 'Manteve (0)'}
                              </span>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="tr-empty">Sem registros de eleitos para este filtro.</p>
              )}
            </div>
          </div>

          {/* Faixa Inferior: Quem Governa e Quem Governou os 6 Estados (2002–2022) */}
          {governorsByState.length > 0 && (
            <div className="tr-gov-strip">
              <div className="tr-gov-head">
                <h3>Quem governa cada estado hoje e quem esteve no poder (2002 a 2022)</h3>
                <span>Clique em qualquer governador(a) eleito(a) para abrir sua trajetória</span>
              </div>

              <div className="tr-gov-rows">
                {governorsByState.map((st) => (
                  <div className="tr-gov-row" key={st.uf}>
                    <div className="tr-gov-uf">
                      <strong>{st.uf}</strong>
                      <small>{stateName(st.uf)}</small>
                    </div>

                    <div className="tr-gov-timeline">
                      {st.historico.map((g) => {
                        const isCurrent = st.atual?.ano === g.ano;
                        return (
                          <button
                            type="button"
                            key={`${g.uf}-${g.ano}`}
                            style={partyStyle(g.partido)}
                            className={isCurrent ? 'tr-gov-card is-current' : 'tr-gov-card'}
                            onClick={() => onOpenCandidate && onOpenCandidate(g)}
                          >
                            <span className="tr-gov-year">
                              {g.ano} {isCurrent ? '· Atual' : ''}
                            </span>
                            <strong>{g.nome}</strong>
                            <b className="tr-gov-party">{g.partido}</b>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ───────────── 3. PLACAR CONECTADO (1º AO 6º LUGAR NAS 3 FAIXAS, 2002–2024) ───────────── */

function PartySlopeSection({
  year,
  onYear,
  cargo,
  onCargo,
  uf,
  onUf,
  metric,
  onMetric,
  profiles,
  activeParty,
  onParty,
  loading,
  error,
  retry,
  innerRef,
}) {
  const topSix = profiles.slice(0, 6);
  const selected = profiles.find((p) => p.party === activeParty) || topSix[0] || null;
  const bandNames = (BAND_TITLES[metric] || BAND_TITLES.populacao).map((t) => t[0]);
  const availableOffices = officesForYear(year);

  const alluvial = useMemo(
    () =>
      alluvialPartyLayout(topSix, {
        topN: 6,
        width: 920,
        height: 320,
        nodeWidth: 184,
        minNodeH: 30,
        padGap: 10,
      }),
    [topSix],
  );

  return (
    <section className="tr-section" id="tr-partidos" ref={innerRef}>
      <header className="tr-section-head">
        <div>
          <h2>Explore os partidos e os perfis ({year})</h2>
          <p>Escolha o recorte. Selecione um partido para acompanhar sua faixa.</p>
        </div>
      </header>

      <div className="tr-controls-row">
        <label className="tr-inline-select">
          <span>Ano:</span>
          <select
            className="tr-select"
            value={year}
            onChange={(e) => onYear(Number(e.target.value))}
          >
            {ALL_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>

        <div className="tr-seg" role="tablist" aria-label="Cargo">
          {availableOffices.map(([val, label]) => (
            <button
              type="button"
              role="tab"
              key={val}
              aria-selected={cargo === val}
              onClick={() => onCargo(val)}
            >
              {label}
            </button>
          ))}
        </div>

        <MetricSwitch value={metric} onChange={onMetric} />

        <select
          className="tr-select"
          value={uf}
          onChange={(e) => onUf(e.target.value)}
          aria-label="Estado"
        >
          <option value="">Todos os 6 estados</option>
          {states.map((s) => (
            <option key={s.uf} value={s.uf}>
              {s.nome}
            </option>
          ))}
        </select>
      </div>

      <Status query={{ loading, error }} retry={retry} label="Calculando ranking dos partidos..." />

      {!loading && topSix.length > 0 && (
        <div className="tr-leaderboard-flow">
          <svg
            viewBox={`0 0 ${alluvial.width} ${alluvial.height}`}
            className="tr-chart-svg tr-flow-svg"
            role="img"
            aria-label="Ranking conectado dos seis maiores partidos nas três faixas municipais"
          >
            {alluvial.xCenters.map((xc, idx) => (
              <text key={xc} x={xc} y="22" textAnchor="middle" className="tr-flow-colhead">
                {bandNames[idx]}
              </text>
            ))}

            {alluvial.ribbons.map((rib) => {
              const isActive = selected?.party === rib.party;
              const color = partyColors[rib.party] || '#174a8b';
              return (
                <path
                  key={`${rib.party}-${rib.from}`}
                  d={rib.d}
                  fill={color}
                  className={
                    isActive ? 'tr-alluvial-ribbon is-active' : 'tr-alluvial-ribbon is-muted'
                  }
                  onClick={() => onParty(rib.party)}
                />
              );
            })}

            {alluvial.nodesByBand.map((colNodes, bIdx) =>
              colNodes.map((node) => {
                const isActive = selected?.party === node.party;
                return (
                  <g
                    key={`${node.party}-${bIdx}`}
                    style={partyStyle(node.party)}
                    className={
                      isActive ? 'tr-plaque-node is-active' : 'tr-plaque-node is-unselected'
                    }
                    onClick={() => onParty(node.party)}
                  >
                    <rect
                      x={node.x0}
                      y={node.y0}
                      width={node.x1 - node.x0}
                      height={node.h}
                      rx="4"
                    />
                    <text x={node.x0 + 10} y={node.yMid + 5} className="tr-plaque-party">
                      {node.rank}º {node.party}
                    </text>
                    <text
                      x={node.x1 - 10}
                      y={node.yMid + 5}
                      textAnchor="end"
                      className="tr-plaque-pct"
                    >
                      {pct(node.value, 1)}
                    </text>
                  </g>
                );
              }),
            )}
          </svg>

          {selected && (
            <div className="tr-party-summary" style={partyStyle(selected.party)} aria-live="polite">
              <div className="tr-party-sum-head">
                <div className="tr-party-id">
                  <span className="tr-party-badge">{selected.party}</span>
                  <strong>
                    {compact(selected.votes)} votos válidos em {year}
                  </strong>
                </div>

                <label className="tr-inline-select">
                  <span>Consultar outro partido:</span>
                  <select
                    className="tr-select"
                    value={selected.party}
                    onChange={(e) => onParty(e.target.value)}
                  >
                    {profiles.map((p) => (
                      <option key={p.party} value={p.party}>
                        {p.party}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="tr-party-sum-cols">
                {[0, 1, 2].map((bIdx) => {
                  const g = selected.groups[bIdx];
                  const val = g?.value;
                  const cVotes = g?.municipios_com_votos ?? 0;
                  const cTotal = g?.municipios ?? 0;
                  return (
                    <div className="tr-party-sum-cell" key={bIdx}>
                      <span>{bandNames[bIdx]}</span>
                      <strong>{known(val) ? `${pct(val, 1)} dos votos` : 'Sem municípios'}</strong>
                      {cTotal > 0 && (
                        <small>
                          Recebeu votos em {num(cVotes)} de {num(cTotal)} cidades
                        </small>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ───────── LINHA DO PODER MUNICIPAL (PREFEITOS E CÂMARA 2004–2024) ───────── */

function MunicipalityPowerPanel({ cityId, revision, onOpenCandidate }) {
  const powerQuery = useRead(
    '/pesquisa/3/municipio-poder',
    { municipio: cityId },
    revision,
    Boolean(cityId),
  );
  const data = powerQuery.data;
  if (powerQuery.loading) {
    return <p className="tr-city-power-loading">Consultando histórico de eleitos da cidade...</p>;
  }
  if (!data) return null;

  const currentMayor = data.prefeito_atual;
  const mayors = data.prefeitos || [];
  const council = (data.camara_partidos || []).slice(0, 6);
  const turnoutHist = (data.abstencao_historica || []).filter((r) => known(r.abstencao));
  const firstTurnout = turnoutHist[0] || null;
  const lastTurnout = turnoutHist.at(-1) || null;
  const turnoutDiff =
    firstTurnout && lastTurnout && firstTurnout.ano !== lastTurnout.ano
      ? lastTurnout.abstencao - firstTurnout.abstencao
      : null;

  const eventLabel = (ev) => {
    if (ev === 'reeleito') return 'Reeleito(a)';
    if (ev === 'mesmo_partido') return 'Mesmo partido manteve';
    if (ev === 'troca_partido') return 'Troca de partido';
    return '';
  };

  return (
    <div className="tr-city-power">
      {currentMayor && (
        <div className="tr-mayor-now" style={partyStyle(currentMayor.partido)}>
          <div>
            <span className="tr-power-label">
              Prefeitura atual (eleito em {currentMayor.ano}
              {currentMayor.turno === 2 ? ', 2º turno' : ''})
            </span>
            <div className="tr-mayor-headline">
              <span className="tr-party-mini">{currentMayor.partido}</span>
              <strong>{currentMayor.nome}</strong>
              {eventLabel(currentMayor.evento) && (
                <em className="tr-mayor-event">{eventLabel(currentMayor.evento)}</em>
              )}
            </div>
            {known(currentMayor.votos) && (
              <small>{num(currentMayor.votos)} votos registrados</small>
            )}
          </div>

          {onOpenCandidate && (
            <button
              type="button"
              className="tr-secondary-btn"
              onClick={() => onOpenCandidate(currentMayor)}
            >
              Ver trajetória do prefeito
            </button>
          )}
        </div>
      )}

      {mayors.length > 0 && (
        <div className="tr-mayor-chain-block">
          <span className="tr-power-label">
            Quem esteve na prefeitura ({mayors[0].ano} a {mayors.at(-1).ano})
          </span>
          <div className="tr-mayor-chain">
            {mayors.map((m) => (
              <button
                type="button"
                key={`${m.ano}-${m.id}`}
                style={partyStyle(m.partido)}
                className={m.atual ? 'tr-mayor-step is-current' : 'tr-mayor-step'}
                onClick={() => onOpenCandidate && onOpenCandidate(m)}
              >
                <span className="tr-ms-year">{m.ano}</span>
                <strong>{m.nome}</strong>
                <b className="tr-ms-party">{m.partido}</b>
              </button>
            ))}
          </div>
        </div>
      )}

      {council.length > 0 && (
        <div className="tr-council-block">
          <span className="tr-power-label">
            Câmara de Vereadores em {data.ano_camara_atual} (comparado a{' '}
            {data.ano_camara_anterior || 'anterior'})
          </span>
          <div className="tr-council-chips">
            {council.map((c) => {
              const grew = c.tendencia === 'cresceu';
              const fell = c.tendencia === 'diminuiu';
              return (
                <span key={c.partido} className="tr-council-chip" style={partyStyle(c.sigla_cor)}>
                  <i className="tr-party-swatch" aria-hidden="true" />
                  <b>{c.partido}</b>: {c.atual} {c.atual === 1 ? 'cadeira' : 'cadeiras'}
                  {c.delta !== null && (
                    <em className={grew ? 'is-up' : fell ? 'is-down' : ''}>
                      {' '}
                      (
                      {grew
                        ? `cresceu ${signedInt(c.delta)}`
                        : fell
                          ? `caiu ${signedInt(c.delta)}`
                          : 'manteve'}
                      )
                    </em>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {firstTurnout && lastTurnout && firstTurnout.ano !== lastTurnout.ano && (
        <p className="tr-city-turnout-arc">
          <b>
            Abstenção no município ({firstTurnout.ano} a {lastTurnout.ano}):
          </b>{' '}
          foi de {pct(firstTurnout.abstencao)} em {firstTurnout.ano} para{' '}
          <b>{pct(lastTurnout.abstencao)}</b> em {lastTurnout.ano} (
          {turnoutDiff > 0.2 ? 'cresceu' : turnoutDiff < -0.2 ? 'diminuiu' : 'ficou estável'}).
        </p>
      )}
    </div>
  );
}

/* ───────────── 4. MAPA + RANKING + LINHA DO PODER DO MUNICÍPIO ───────────── */

function mapBinsForMode(mode) {
  if (mode === 'pib_pc')
    return {
      label: 'PIB por pessoa',
      breaks: [18000, 30000, 50000, 80000],
      legend: ['Até R$ 18 mil', '18 a 30 mil', '30 a 50 mil', '50 a 80 mil', 'Acima de 80 mil'],
      fmt: (v) => (known(v) ? `R$ ${compact(v)}` : 'Sem dado'),
    };
  if (mode === 'idhm')
    return {
      label: 'IDHM',
      breaks: [0.58, 0.64, 0.7, 0.75],
      legend: ['Até 0,58', '0,58 a 0,64', '0,64 a 0,70', '0,70 a 0,75', '0,75 ou mais'],
      fmt: (v) => (known(v) ? num(v, 3) : 'Sem dado'),
    };
  if (mode === 'participacao_partido')
    return {
      label: 'Votos no partido',
      breaks: [5, 12, 22, 35],
      legend: ['Até 5%', '5% a 12%', '12% a 22%', '22% a 35%', '35% ou mais'],
      fmt: (v) => pct(v, 1),
    };
  return {
    label: 'Abstenção',
    breaks: [14, 18, 22, 26],
    legend: ['Até 14%', '14% a 18%', '18% a 22%', '22% a 26%', '26% ou mais'],
    fmt: (v) => pct(v, 1),
  };
}

function colorForValue(val, breaks) {
  if (!known(val)) return '#ded8c8';
  let idx = 0;
  for (const b of breaks) if (val >= b) idx += 1;
  return MAP_PALETTE[idx];
}

function TerritoryAtlasAndRanking({
  rows,
  year,
  uf,
  onUf,
  porte,
  onPorte,
  activeParty,
  selectedCityId,
  onSelectCityId,
  loading,
  error,
  retry,
  revision,
  onGo,
  onOpenCandidate,
  innerRef,
}) {
  const [mapMode, setMapMode] = useState('abstencao');
  const [order, setOrder] = useState('desc');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [geoState, setGeoState] = useState({ source: null, geo: null, error: false });

  const source = uf || 'estados';
  useEffect(() => {
    let active = true;
    if (geoCache.has(source)) {
      setGeoState({ source, geo: geoCache.get(source), error: false });
      return;
    }
    setGeoState({ source: null, geo: null, error: false });
    fetch(`/maps/${source}.geojson`)
      .then((r) => {
        if (!r.ok) throw new Error('Mapa indisponível');
        return r.json();
      })
      .then(prepareGeography)
      .then((geo) => {
        geoCache.set(source, geo);
        if (active) setGeoState({ source, geo, error: false });
      })
      .catch(() => {
        if (active) setGeoState({ source, geo: null, error: true });
      });
    return () => {
      active = false;
    };
  }, [source]);

  useEffect(() => {
    setPage(0);
  }, [mapMode, order, uf, porte, search, year, activeParty]);

  const geo = geoState.source === source ? geoState.geo : null;
  const pathGen = useMemo(
    () =>
      geo
        ? geoPath(
            geoMercator().fitExtent(
              [
                [16, 14],
                [544, 376],
              ],
              geo,
            ),
          )
        : null,
    [geo],
  );

  const cityLookup = useMemo(() => new Map(rows.map((r) => [String(r.id), r])), [rows]);
  const stateStickerMap = useMemo(() => {
    const list = stateTurnoutStickers(rows, UFS);
    return new Map(list.map((s) => [s.uf, s]));
  }, [rows]);

  const bins = mapBinsForMode(mapMode);
  const ranking = useMemo(
    () => rankMunicipalities(rows, { metric: mapMode, order, porte, query: search }),
    [rows, mapMode, order, porte, search],
  );

  const pageCount = Math.max(1, Math.ceil(ranking.items.length / RANK_PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = ranking.items.slice(safePage * RANK_PAGE_SIZE, (safePage + 1) * RANK_PAGE_SIZE);

  const activeCity = cityLookup.get(String(selectedCityId)) || ranking.items[0] || rows[0] || null;

  const sizeBandIdx = activeCity ? profileBand(activeCity.populacao, 'populacao') : null;
  const sizeLabel = sizeBandIdx != null ? BAND_TITLES.populacao[sizeBandIdx][0] : 'Município';

  return (
    <section className="tr-section" id="tr-mapa" ref={innerRef}>
      <header className="tr-section-head">
        <div>
          <h2>Mapa, ranking e quem comanda cada cidade ({year})</h2>
          <p>
            Selecione um município no mapa ou no ranking para ver o prefeito atual, todos os
            prefeitos desde 2004 e a mudança na Câmara
          </p>
        </div>
      </header>

      <div className="tr-controls-row">
        <div className="tr-seg" role="tablist" aria-label="Indicador do mapa e do ranking">
          <button
            type="button"
            role="tab"
            aria-selected={mapMode === 'abstencao'}
            onClick={() => setMapMode('abstencao')}
          >
            Abstenção
          </button>
          {activeParty && (
            <button
              type="button"
              role="tab"
              aria-selected={mapMode === 'participacao_partido'}
              onClick={() => setMapMode('participacao_partido')}
            >
              Votos do {activeParty}
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={mapMode === 'pib_pc'}
            onClick={() => setMapMode('pib_pc')}
          >
            PIB por pessoa
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mapMode === 'idhm'}
            onClick={() => setMapMode('idhm')}
          >
            IDHM
          </button>
        </div>

        <div className="tr-uf-bar" role="radiogroup" aria-label="Filtrar estado">
          <button
            type="button"
            role="radio"
            aria-checked={!uf}
            onClick={() => {
              onUf('');
              onSelectCityId('');
            }}
          >
            6 estados
          </button>
          {states.map((s) => (
            <button
              type="button"
              role="radio"
              key={s.uf}
              aria-checked={uf === s.uf}
              onClick={() => {
                onUf(s.uf);
                onSelectCityId('');
              }}
            >
              {s.uf}
            </button>
          ))}
        </div>

        <select
          className="tr-select"
          value={porte}
          onChange={(e) => onPorte(e.target.value)}
          aria-label="Filtrar porte municipal"
        >
          <option value="">Todos os portes</option>
          <option value="0">Pequenas (até 20 mil)</option>
          <option value="1">Médias (20 a 100 mil)</option>
          <option value="2">Grandes (mais de 100 mil)</option>
        </select>
      </div>

      <Status query={{ loading, error }} retry={retry} />

      {!loading && rows.length > 0 && (
        <div className="tr-split">
          {/* Coluna esquerda: Mapa + Ficha e Linha do Poder do Município */}
          <div className="tr-col">
            <div className="tr-map-head">
              <span>
                {uf
                  ? `${stateName(uf)}: clique em uma cidade no mapa ou ao lado`
                  : 'Clique em um dos 6 estados pintados para ver seus municípios'}
              </span>
              {uf && (
                <button type="button" className="tr-text-btn" onClick={() => onUf('')}>
                  Voltar aos 6 estados
                </button>
              )}
            </div>

            <div className="tr-map-frame">
              {!geo ? (
                <p className="tr-map-loading">
                  {geoState.error ? 'Malha geográfica indisponível.' : 'Carregando mapa...'}
                </p>
              ) : (
                <svg
                  viewBox="0 0 560 390"
                  className="tr-map-svg"
                  role="img"
                  aria-label={uf ? `Mapa municipal de ${stateName(uf)}` : 'Mapa dos seis estados'}
                >
                  {geo.features.map((feat, i) => {
                    if (!uf) {
                      const stateCode = feat.properties?.uf || feat.properties?.sigla || '';
                      const inScope = COVERAGE.includes(stateCode);
                      const st = stateStickerMap.get(stateCode);
                      const val =
                        mapMode === 'participacao_partido' ? st?.partyShare : st?.abstencao;
                      const isActiveUf = activeCity?.uf === stateCode;
                      return (
                        <path
                          key={stateCode || i}
                          d={pathGen(feat) || ''}
                          fill={inScope ? colorForValue(val, bins.breaks) : '#ebe4d4'}
                          stroke={isActiveUf ? '#172b2a' : '#fffcf5'}
                          strokeWidth={isActiveUf ? 2 : inScope ? 1.2 : 0.6}
                          className={inScope ? 'is-clickable' : ''}
                          onClick={() => inScope && onUf(stateCode)}
                        >
                          {inScope && (
                            <title>
                              {stateName(stateCode)}: {bins.fmt(val)}
                            </title>
                          )}
                        </path>
                      );
                    }

                    const mId = municipalityId(feat);
                    const cityRow = cityLookup.get(mId);
                    const inPorte =
                      porte === '' ||
                      (cityRow && profileBand(cityRow.populacao, 'populacao') === Number(porte));
                    const val = inPorte ? cityRow?.[mapMode] : null;
                    const isPicked = activeCity && String(activeCity.id) === mId;

                    return (
                      <path
                        key={mId || i}
                        d={pathGen(feat) || ''}
                        fill={inPorte ? colorForValue(val, bins.breaks) : '#ebe4d4'}
                        stroke={isPicked ? '#b8422f' : '#fffcf5'}
                        strokeWidth={isPicked ? 2.2 : 0.45}
                        className={cityRow ? 'is-clickable' : ''}
                        onClick={() => cityRow && onSelectCityId(String(cityRow.id))}
                      >
                        <title>
                          {cityRow ? `${cityRow.nome}: ${bins.fmt(cityRow[mapMode])}` : 'Município'}
                        </title>
                      </path>
                    );
                  })}
                </svg>
              )}
            </div>

            <div className="tr-map-legend" aria-hidden="true">
              {bins.legend.map((lbl, idx) => (
                <span key={lbl}>
                  <i style={{ background: MAP_PALETTE[idx] }} />
                  {lbl}
                </span>
              ))}
            </div>

            {activeCity && (
              <div className="tr-city-readout" aria-live="polite">
                <div className="tr-city-title">
                  <div>
                    <h3>
                      {activeCity.nome} ({activeCity.uf})
                    </h3>
                    <span>
                      {sizeLabel}, {num(activeCity.populacao)} moradores
                    </span>
                  </div>
                  <div className="tr-city-actions">
                    {!uf && (
                      <button
                        type="button"
                        className="tr-secondary-btn"
                        onClick={() => onUf(activeCity.uf)}
                      >
                        Mapa de {activeCity.uf}
                      </button>
                    )}
                    {onGo && (
                      <button
                        type="button"
                        className="tr-primary-btn"
                        onClick={() =>
                          onGo('territorios', 'municipio', '', {
                            uf: activeCity.uf,
                            municipioId: activeCity.id,
                            municipioNome: activeCity.nome,
                          })
                        }
                      >
                        Ficha completa
                      </button>
                    )}
                  </div>
                </div>

                <dl className="tr-city-metrics">
                  <div>
                    <dt>Abstenção ({year})</dt>
                    <dd>{pct(activeCity.abstencao)}</dd>
                  </div>
                  {activeParty && (
                    <div>
                      <dt>Votos no {activeParty}</dt>
                      <dd>{pct(activeCity.participacao_partido)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>PIB por pessoa</dt>
                    <dd>
                      {known(activeCity.pib_pc) ? `R$ ${num(activeCity.pib_pc, 0)}` : 'Sem dado'}
                    </dd>
                  </div>
                  <div>
                    <dt>IDHM</dt>
                    <dd>{known(activeCity.idhm) ? num(activeCity.idhm, 3) : 'Sem dado'}</dd>
                  </div>
                </dl>

                <MunicipalityPowerPanel
                  cityId={String(activeCity.id)}
                  revision={revision}
                  onOpenCandidate={onOpenCandidate}
                />
              </div>
            )}
          </div>

          {/* Coluna direita: Ranking Direto */}
          <div className="tr-col tr-col-ruled tr-ranking-col">
            <div className="tr-rank-controls">
              <div className="tr-seg" role="tablist" aria-label="Ordenação do ranking">
                <button
                  type="button"
                  role="tab"
                  aria-selected={order === 'desc'}
                  onClick={() => setOrder('desc')}
                >
                  Maiores valores
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={order === 'asc'}
                  onClick={() => setOrder('asc')}
                >
                  Menores valores
                </button>
              </div>

              <input
                type="search"
                className="tr-search-input"
                placeholder="Buscar cidade..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Buscar município no ranking"
              />
            </div>

            <div className="tr-rank-meta">
              <span>
                Ranking de <b>{bins.label.toLowerCase()}</b> ({num(ranking.totalRanked)} cidades
                {ranking.missingCount > 0 ? `, ${num(ranking.missingCount)} sem dado` : ''})
              </span>
            </div>

            {pageItems.length > 0 ? (
              <ol className="tr-rank-list">
                {pageItems.map((item) => {
                  const isSelected = activeCity && String(activeCity.id) === String(item.id);
                  const barPct =
                    ranking.maxValue > 0
                      ? Math.max(3, Math.min(100, (Math.abs(item.value) / ranking.maxValue) * 100))
                      : 0;

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={isSelected ? 'tr-rank-row is-selected' : 'tr-rank-row'}
                        onClick={() => onSelectCityId(String(item.id))}
                      >
                        <span className="tr-rank-pos">{item.rank}º</span>

                        <span className="tr-rank-body">
                          <span className="tr-rank-top">
                            <strong>
                              {item.nome} ({item.uf})
                            </strong>
                            <b className="tr-rank-val">{bins.fmt(item.value)}</b>
                          </span>

                          <span className="tr-rank-bar" aria-hidden="true">
                            <i style={{ width: `${barPct}%` }} />
                          </span>

                          <span className="tr-rank-sub">
                            {compact(item.populacao)} hab., PIB{' '}
                            {known(item.pib_pc) ? `R$ ${compact(item.pib_pc)}` : '—'}, IDHM{' '}
                            {known(item.idhm) ? num(item.idhm, 3) : '—'}
                            {mapMode !== 'abstencao' ? `, abstenção ${pct(item.abstencao, 1)}` : ''}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="tr-empty">Nenhum município encontrado para essa busca.</p>
            )}

            {ranking.items.length > RANK_PAGE_SIZE && (
              <nav className="tr-pagination" aria-label="Páginas do ranking municipal">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Anterior
                </button>
                <span>
                  Página {safePage + 1} de {pageCount}
                </span>
                <button
                  type="button"
                  disabled={safePage + 1 >= pageCount}
                  onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                >
                  Próxima
                </button>
              </nav>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ───────────── 5. MATRIZ PORTE × ECONOMIA + SETAS ESTADUAIS 2022–2024 ───────────── */

function heatCellClass(abstencao) {
  if (!known(abstencao)) return 'tr-heat-0';
  if (abstencao >= 23) return 'tr-heat-4';
  if (abstencao >= 19) return 'tr-heat-3';
  if (abstencao >= 15.5) return 'tr-heat-2';
  return 'tr-heat-1';
}

function MatrixAndStatesSection({
  activeRows,
  before22,
  after24,
  year,
  onPickSizeAndJump,
  onJumpState,
}) {
  const [econMetric, setEconMetric] = useState('pib_pc');
  const matrix = useMemo(
    () => crossProfileMatrix(activeRows, econMetric),
    [activeRows, econMetric],
  );

  const st22 = useMemo(() => stateTurnoutStickers(before22, UFS), [before22]);
  const st24 = useMemo(() => stateTurnoutStickers(after24, UFS), [after24]);
  const statePairs = useMemo(
    () =>
      UFS.map((uf) => ({
        uf,
        nome: stateName(uf),
        v22: st22.find((s) => s.uf === uf)?.abstencao ?? null,
        v24: st24.find((s) => s.uf === uf)?.abstencao ?? null,
      })).sort((a, b) => (a.v24 ?? 0) - (b.v24 ?? 0)),
    [st22, st24],
  );

  const scaleX = (val) => 56 + Math.max(0, Math.min(1, (val - 12) / 18)) * 276;

  return (
    <section className="tr-section" id="tr-cruzamento">
      <div className="tr-split">
        <div className="tr-col">
          <header className="tr-col-head">
            <div>
              <h2>Tamanho ou economia: o que pesa mais nas faltas ({year})</h2>
              <p>Compare cidades pequenas, médias e grandes divididas por renda ou IDHM</p>
            </div>
            <div className="tr-seg" role="tablist" aria-label="Indicador econômico">
              <button
                type="button"
                role="tab"
                aria-selected={econMetric === 'pib_pc'}
                onClick={() => setEconMetric('pib_pc')}
              >
                PIB por pessoa
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={econMetric === 'idhm'}
                onClick={() => setEconMetric('idhm')}
              >
                IDHM
              </button>
            </div>
          </header>

          <div
            className="tr-matrix-grid"
            role="group"
            aria-label="Abstenção cruzando porte municipal e nível econômico"
          >
            <div className="tr-matrix-head">
              <span>Porte da cidade</span>
              {matrix.econLabels.map((lbl) => (
                <span key={lbl}>{lbl}</span>
              ))}
            </div>

            {matrix.rows.map((row) => (
              <div className="tr-matrix-row" key={row.sizeLabel}>
                <button
                  type="button"
                  className="tr-row-link"
                  onClick={() => onPickSizeAndJump(String(row.sizeBand))}
                >
                  {row.sizeLabel}
                </button>
                {row.cells.map((cell) => {
                  const fillW = known(cell.abstencao)
                    ? Math.min(100, Math.round((cell.abstencao / 30) * 100))
                    : 0;
                  return (
                    <div
                      key={cell.econLabel}
                      className={`tr-matrix-cell ${heatCellClass(cell.abstencao)}`}
                    >
                      <strong>{pct(cell.abstencao)}</strong>
                      <span className="tr-cell-meter" aria-hidden="true">
                        <i style={{ width: `${fillW}%` }} />
                      </span>
                      <small>{num(cell.n)} cidades</small>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="tr-col tr-col-ruled">
          <header className="tr-col-head">
            <div>
              <h2>Como cada estado mudou de 2022 para 2024</h2>
              <p>A seta parte da abstenção de 2022 e aponta para onde chegou em 2024</p>
            </div>
          </header>

          <svg
            viewBox="0 0 490 292"
            className="tr-chart-svg"
            role="img"
            aria-label="Setas mostrando a mudança da taxa de abstenção de 2022 para 2024 nos seis estados"
          >
            <defs>
              <marker
                id="tr-arrow-down"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" className="tr-marker-down" />
              </marker>
              <marker
                id="tr-arrow-up"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" className="tr-marker-up" />
              </marker>
            </defs>

            {[12, 16, 20, 24, 28].map((t) => {
              const x = scaleX(t);
              return (
                <g key={t}>
                  <line x1={x} y1="26" x2={x} y2="274" className="tr-grid-line" />
                  <text x={x} y="18" textAnchor="middle" className="tr-grid-label">
                    {t}%
                  </text>
                </g>
              );
            })}

            {statePairs.map((s, idx) => {
              const y = 50 + idx * 41;
              const x1 = known(s.v22) ? scaleX(s.v22) : 56;
              const x2 = known(s.v24) ? scaleX(s.v24) : 56;
              const fell = known(s.v22) && known(s.v24) && s.v24 < s.v22;

              return (
                <g key={s.uf} className="tr-arrow-row" onClick={() => onJumpState(s.uf)}>
                  <line x1="48" y1={y} x2="342" y2={y} className="tr-arc-baseline" />
                  <text x="10" y={y + 5} className="tr-arc-uf">
                    {s.uf}
                  </text>

                  <circle cx={x1} cy={y} r="3.5" className="tr-start-dot" />
                  <line
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    className={fell ? 'tr-arrow-line is-down' : 'tr-arrow-line is-up'}
                    markerEnd={fell ? 'url(#tr-arrow-down)' : 'url(#tr-arrow-up)'}
                  />

                  <rect
                    x="350"
                    y={y - 11}
                    width="44"
                    height="20"
                    rx="3"
                    className={fell ? 'tr-tag-bg is-down' : 'tr-tag-bg is-up'}
                  />
                  <text x="372" y={y + 3} textAnchor="middle" className="tr-tag-txt">
                    {fell ? 'Caiu' : 'Subiu'}
                  </text>

                  <text x="402" y={y + 4} className="tr-arrow-nums">
                    {num(s.v22, 1)}% para {pct(s.v24, 1)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────── COMPONENTE PRINCIPAL ───────────────────── */

export default function TerritorioStory({ onGo, embedded = false }) {
  const [year, setYear] = useState(2024);
  const [cargo, setCargo] = useState('VEREADOR');
  const [uf, setUf] = useState('');
  const [porte, setPorte] = useState('');
  const [metric, setMetric] = useState('populacao');
  const [party, setParty] = useState('');
  const [selectedCityId, setSelectedCityId] = useState('');
  const [revision, setRevision] = useState(0);

  const generalHistory = useRead('/pesquisa/3/trajetoria', {}, revision);
  const scrollToId = (id) =>
    document
      .getElementById(id)
      ?.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
  const partidosRef = useRef(null);
  const mapaRef = useRef(null);

  const retry = () => setRevision((n) => n + 1);
  const scrollTo = (ref) =>
    ref.current?.scrollIntoView({
      block: 'start',
      behavior: reduceMotion() ? 'auto' : 'smooth',
    });

  const changeYear = (nextYear) => {
    setYear(nextYear);
    const valid = officesForYear(nextYear);
    if (!valid.some(([val]) => val === cargo)) {
      setCargo(valid[0][0]);
    }
  };

  const openCandidate = (candRow) => {
    if (!onGo || !candRow) return;
    onGo('candidatos', 'perfil', '', candidateContext(candRow));
  };

  const before22 = useRead(
    '/pesquisa/3',
    { ano: 2022, cargo: 'DEPUTADO FEDERAL', metric: 'populacao', target: 'abstencao' },
    revision,
  );
  const after24 = useRead(
    '/pesquisa/3',
    { ano: 2024, cargo: 'VEREADOR', metric: 'populacao', target: 'abstencao' },
    revision,
  );

  const overviewOffice = MUNICIPAL_YEARS.includes(year) ? 'VEREADOR' : 'DEPUTADO FEDERAL';
  const yearTurnoutQuery = useRead(
    '/pesquisa/3',
    { ano: year, cargo: overviewOffice, metric: 'populacao', target: 'abstencao' },
    revision,
    year !== 2024 && year !== 2022,
  );

  const activeOverviewRows =
    year === 2024
      ? after24.data?.rows || []
      : year === 2022
        ? before22.data?.rows || []
        : yearTurnoutQuery.data?.rows || [];

  const overviewProfileQuery = useRead(
    '/pesquisa/3/partidos-perfil',
    {
      ano: 2024,
      cargo: 'VEREADOR',
      uf: '',
      metric: 'populacao',
      porte: '',
    },
    revision,
  );
  const overviewProfiles = useMemo(
    () => partyProfiles(overviewProfileQuery.data?.rows || []),
    [overviewProfileQuery.data],
  );
  const bandLeaders = useMemo(() => topPartiesByBand(overviewProfiles, 3), [overviewProfiles]);

  const profileQuery = useRead(
    '/pesquisa/3/partidos-perfil',
    { ano: year, cargo, uf, metric, porte: '' },
    revision,
  );
  const profiles = useMemo(() => partyProfiles(profileQuery.data?.rows || []), [profileQuery.data]);
  const activeParty = profiles.find((p) => p.party === party)?.party || profiles[0]?.party || '';

  const local = useRead(
    '/pesquisa/3',
    { ano: year, cargo, uf, partido: activeParty, metric, target: 'abstencao', porte: '' },
    revision,
    Boolean(activeParty),
  );

  return (
    <div className="tr-page">
      {!embedded && onGo && (
        <button type="button" className="catalog-back" onClick={() => onGo('perguntas')}>
          Voltar às dez perguntas
        </button>
      )}

      <header className="tr-header">
        <div className="tr-title-block">
          <h1>Território, voto e abstenção.</h1>
          <p className="tr-subhead">
            CE, MA, MS, RJ, RN e RS. Do panorama às diferenças entre municípios.
          </p>
        </div>

        <nav className="tr-nav" aria-label="Seções da página">
          <button onClick={() => scrollToId('tr-trajetoria')}>Trajetória</button>
          <button onClick={() => scrollToId('tr-perfis')}>Perfis</button>
          <button onClick={() => scrollTo(partidosRef)}>Explorar</button>
        </nav>
      </header>

      <GeneralTrajectory
        query={generalHistory}
        retry={retry}
        revision={revision}
        onPickOffice={(nextYear, nextCargo) => {
          changeYear(nextYear);
          setCargo(nextCargo);
          setUf('');
          setPorte('');
          setParty('');
          scrollTo(partidosRef);
        }}
      />
      <Status query={before22} retry={retry} />
      <Status query={after24} retry={retry} />

      {before22.data && after24.data && (
        <>
          <TerritoryOverview
            activeRows={after24.data.rows || []}
            guided
            before22={before22.data?.rows || []}
            after24={after24.data?.rows || []}
            year={2024}
            onYear={changeYear}
            metric="populacao"
            onMetric={setMetric}
            bandLeaders={bandLeaders}
            onPickParty={(sigla) => {
              changeYear(2024);
              setCargo('VEREADOR');
              setParty(sigla);
              scrollTo(partidosRef);
            }}
          />
        </>
      )}

      <PartySlopeSection
        year={year}
        onYear={changeYear}
        cargo={cargo}
        onCargo={setCargo}
        uf={uf}
        onUf={setUf}
        metric={metric}
        onMetric={setMetric}
        profiles={profiles}
        activeParty={activeParty}
        onParty={setParty}
        loading={Boolean(profileQuery.loading)}
        error={Boolean(profileQuery.error)}
        retry={retry}
        innerRef={partidosRef}
      />

      <HistoricalPowerSection
        uf={uf}
        onUf={setUf}
        porte={porte}
        onPorte={setPorte}
        metric={metric}
        onMetric={setMetric}
        revision={revision}
        onRetry={retry}
        onOpenCandidate={onGo ? openCandidate : null}
        onPickParty={(sigla) => {
          setParty(sigla);
          scrollTo(partidosRef);
        }}
      />

      <MatrixAndStatesSection
        activeRows={activeOverviewRows}
        before22={before22.data?.rows || []}
        after24={after24.data?.rows || []}
        year={year}
        onPickSizeAndJump={(band) => {
          setPorte(band);
          scrollTo(mapaRef);
        }}
        onJumpState={(chosenUf) => {
          setUf(chosenUf);
          scrollTo(mapaRef);
        }}
      />

      <TerritoryAtlasAndRanking
        rows={local.data?.rows || []}
        year={year}
        uf={uf}
        onUf={setUf}
        porte={porte}
        onPorte={setPorte}
        activeParty={activeParty}
        selectedCityId={selectedCityId}
        onSelectCityId={setSelectedCityId}
        loading={Boolean(local.loading)}
        error={Boolean(local.error)}
        retry={retry}
        revision={revision}
        onGo={onGo}
        onOpenCandidate={onGo ? openCandidate : null}
        innerRef={mapaRef}
      />

      <footer className="tr-footer">
        <details>
          <summary>Fontes, anos de referência e limites metodológicos</summary>
          <p>
            Seis estados. Abstenção anual disponível em 2022 e 2024, sem turno identificado.
            População e PIB: 2022; IDHM: 2010. Faixas fixas na comparação histórica. PIB por
            habitante não é renda familiar. Eleitos refletem os resultados nas urnas, não
            necessariamente o exercício atual do mandato. Renomeações partidárias são harmonizadas;
            fusões permanecem separadas.
          </p>
        </details>
      </footer>
    </div>
  );
}
