import { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { request } from '../data/client.js';
import { states } from '../data/catalog.js';
import { partyStyle } from '../catalog/partyColors.js';
import { COVERAGE, municipalityId, prepareGeography } from '../atlas/geography.js';
import {
  cityExtremes,
  known,
  metrics,
  partyProfiles,
  profileBand,
  stateTurnoutStickers,
  topPartiesByBand,
  turnoutComparison,
  turnoutGroups,
} from '../data/territorioStory.js';
import './territorio-story.css';

const UFS = states.map((s) => s.uf);
const OFFICES = {
  2024: [
    ['VEREADOR', 'Vereador'],
    ['PREFEITO', 'Prefeito'],
  ],
  2022: [
    ['DEPUTADO FEDERAL', 'Deputado federal'],
    ['DEPUTADO ESTADUAL', 'Deputado estadual'],
    ['GOVERNADOR', 'Governador'],
    ['SENADOR', 'Senador'],
  ],
};

const BAND_TITLES = {
  populacao: [
    ['Cidades pequenas', 'Até 20 mil moradores'],
    ['Cidades médias', '20 a 100 mil moradores'],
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
  aptos: [
    ['Menor colégio', 'Até 20 mil eleitores'],
    ['Colégio médio', '20 a 100 mil eleitores'],
    ['Grande colégio', 'Mais de 100 mil eleitores'],
  ],
};

const MAP_PALETTE = ['#e6dec8', '#b8d4cc', '#67a395', '#287265', '#13463d'];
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

const oneIn = (rate) => {
  if (!known(rate) || rate <= 0) return null;
  const n = Math.max(1, Math.round(100 / rate));
  return `1 em cada ${n} eleitores`;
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

function Status({ query, retry, label = 'Carregando municípios…' }) {
  if (query.loading)
    return (
      <p className="tr-status" role="status">
        <span className="tr-pulse" aria-hidden="true" />
        {label}
      </p>
    );
  if (query.error)
    return (
      <p className="tr-status is-error" role="alert">
        Não foi possível carregar agora.{' '}
        <button type="button" onClick={retry}>
          Tentar de novo
        </button>
      </p>
    );
  return null;
}

function VoterDotsTwenty({ rate, label }) {
  if (!known(rate)) return null;
  const absent = Math.max(1, Math.min(20, Math.round((rate / 100) * 20)));
  return (
    <div
      className="tr-voter-dots"
      role="img"
      aria-label={`${label}: ${pct(rate)} não votaram (cerca de ${absent} em cada 20 eleitores)`}
    >
      {Array.from({ length: 20 }, (_, i) => (
        <i key={i} className={i < absent ? 'is-absent' : 'is-present'} />
      ))}
    </div>
  );
}

function MetricPills({ value, onChange }) {
  return (
    <div className="tr-pills" role="tablist" aria-label="Recorte socioeconômico">
      {[
        ['populacao', 'Tamanho (População)'],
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

/* ───────────── 1. PANORAMA EM 3 COLUNAS: PEQUENO × MÉDIO × GRANDE (OU RENDA/IDH) ───────────── */

export function TerritoryOverview({
  before,
  after,
  year,
  onYear,
  metric,
  onMetric,
  bandLeaders,
  onPickParty,
}) {
  const comparison = useMemo(() => turnoutComparison(before, after), [before, after]);
  const rows = year === 2024 ? after : before;
  const groups = useMemo(() => turnoutGroups(rows, metric), [rows, metric]);
  const titles = BAND_TITLES[metric] || BAND_TITLES.populacao;

  return (
    <section className="tr-panorama" aria-label="Retrato das três faixas de municípios">
      <div className="tr-pano-controls">
        <div className="tr-tabs" role="tablist" aria-label="Ano da eleição">
          <button
            type="button"
            role="tab"
            aria-selected={year === 2024}
            onClick={() => onYear(2024)}
          >
            2024 · Municipal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={year === 2022}
            onClick={() => onYear(2022)}
          >
            2022 · Geral
          </button>
        </div>

        <MetricPills value={metric} onChange={onMetric} />
      </div>

      <div className="tr-band-grid">
        {groups.map((g, idx) => {
          const [heading, subtitle] = titles[idx] || [g.label, ''];
          const ratio = oneIn(g.value);
          const topParties = bandLeaders[idx]?.leaders || [];

          return (
            <article className="tr-band-card" key={g.label}>
              <div className="tr-band-top">
                <div>
                  <span className="tr-tier-badge">FAIXA {idx + 1}</span>
                  <h3>{heading}</h3>
                  <small>{subtitle}</small>
                </div>
                <span className="tr-city-count">{num(g.n)} cidades</span>
              </div>

              <div className="tr-abstention-box">
                <div className="tr-abs-nums">
                  <span>Não foram votar ({year})</span>
                  <strong>{pct(g.value)}</strong>
                  {ratio && <small>{ratio}</small>}
                </div>
                <VoterDotsTwenty rate={g.value} label={heading} />
                <span className="tr-dots-caption">
                  Em cada 20 eleitores, os laranjas faltaram à urna
                </span>
              </div>

              {topParties.length > 0 && (
                <div className="tr-band-parties">
                  <span className="tr-mini-label">Mais votados nesta faixa</span>
                  <div className="tr-mini-stickers">
                    {topParties.map((p, pIdx) => (
                      <button
                        type="button"
                        key={p.party}
                        className="tr-round-sticker"
                        style={{
                          ...partyStyle(p.party),
                          '--tilt': ((idx * 19 + pIdx * 31) % 7) - 3 + 'deg',
                        }}
                        onClick={() => onPickParty(p.party)}
                        title={`Ver perfil do ${p.party}`}
                      >
                        <b>{p.party}</b>
                        <small>{pct(p.value, 0)}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {comparison.n > 0 && (
        <div className="tr-insight-strip">
          <span className="tr-pill-highlight">CURIOSIDADE 2022 → 2024</span>
          <p>
            A abstenção caiu em <b>{num(comparison.down)}</b> das <b>{num(comparison.n)}</b> cidades
            do interior — mas como subiu nas metrópoles, o total geral de eleitores passou de{' '}
            <b>{pct(comparison.before)}</b> (2022) para <b>{pct(comparison.after)}</b> (2024).
          </p>
        </div>
      )}
    </section>
  );
}

/* ───────────── 2. MURAL DE ADESIVOS DOS 6 ESTADOS (2 COLUNAS) ───────────── */

function StateStickersSection({ beforeRows, afterRows, year, selectedUf, onSelectUf, onJumpMap }) {
  const stickers24 = useMemo(() => stateTurnoutStickers(afterRows, UFS), [afterRows]);
  const stickers22 = useMemo(() => stateTurnoutStickers(beforeRows, UFS), [beforeRows]);

  const byUf22 = useMemo(() => new Map(stickers22.map((s) => [s.uf, s])), [stickers22]);
  const currentList = year === 2024 ? stickers24 : stickers22;

  const activeUf = selectedUf || 'RJ';
  const activeRows = (year === 2024 ? afterRows : beforeRows).filter((r) => r.uf === activeUf);
  const stateBands = useMemo(() => turnoutGroups(activeRows, 'populacao'), [activeRows]);
  const s22 = byUf22.get(activeUf);
  const s24 = stickers24.find((s) => s.uf === activeUf);

  return (
    <section className="tr-block" id="tr-estados">
      <header className="tr-block-head">
        <div>
          <span className="tr-kicker">OS SEIS ESTADOS</span>
          <h3>No Nordeste falta menos gente; no RJ, RS e MS passa de 1 em 4</h3>
        </div>
        <small className="tr-hint">Clique em um estado para comparar suas cidades</small>
      </header>

      <div className="tr-two-col-wide">
        <div className="tr-state-board">
          {currentList.map((s, idx) => {
            const prev = byUf22.get(s.uf);
            const curr24 = stickers24.find((x) => x.uf === s.uf);
            const roseIn24 =
              known(curr24?.abstencao) &&
              known(prev?.abstencao) &&
              curr24.abstencao > prev.abstencao;
            const isSelected = activeUf === s.uf;

            return (
              <button
                type="button"
                key={s.uf}
                aria-pressed={isSelected}
                className={
                  'tr-uf-sticker' +
                  (roseIn24 ? ' is-high' : ' is-low') +
                  (isSelected ? ' is-selected' : '')
                }
                style={{ '--tilt': ((idx * 37) % 7) - 3 + 'deg' }}
                onClick={() => onSelectUf(s.uf)}
              >
                <em className="tr-uf-tag">
                  {year === 2024
                    ? roseIn24
                      ? '↑ Mais faltas'
                      : '↓ Mais presença'
                    : `${s.municipios} cidades`}
                </em>
                <b>{s.uf}</b>
                <strong>{pct(s.abstencao)}</strong>
                <small>
                  {year === 2024 && known(prev?.abstencao)
                    ? `era ${pct(prev.abstencao)} em 2022`
                    : 'não votaram'}
                </small>
              </button>
            );
          })}
        </div>

        <aside className="tr-side-card" aria-live="polite">
          <span className="tr-kicker">
            {stateName(activeUf)} · {activeRows.length} cidades
          </span>
          <h4>Quem falta por tamanho de cidade ({year})</h4>

          {s22 && s24 && (
            <div className="tr-side-compare">
              <span>
                2022: <b>{pct(s22.abstencao)}</b>
              </span>
              <span>→</span>
              <span>
                2024: <b>{pct(s24.abstencao)}</b>
              </span>
            </div>
          )}

          <ul className="tr-tier-bars">
            {stateBands.map((b, idx) => (
              <li key={b.label}>
                <div className="tr-tb-head">
                  <span>{BAND_TITLES.populacao[idx][0]}</span>
                  <strong>{known(b.value) ? pct(b.value) : 'Sem cidades'}</strong>
                </div>
                <div className="tr-tb-track">
                  <i
                    style={{
                      width: `${known(b.value) ? Math.min(100, (b.value / 35) * 100) : 0}%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>

          <button type="button" className="tr-primary-btn" onClick={() => onJumpMap(activeUf)}>
            Abrir mapa de {stateName(activeUf)} ↓
          </button>
        </aside>
      </div>
    </section>
  );
}

/* ───────────── 3. PARTIDOS POR PERFIL MUNICIPAL (2 COLUNAS) ───────────── */

function PartyTerritorySection({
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

  const maxShare = Math.max(15, ...topSix.flatMap((p) => p.groups.map((g) => g?.value || 0)));

  return (
    <section className="tr-block" id="tr-partidos" ref={innerRef}>
      <header className="tr-block-head">
        <div>
          <span className="tr-kicker">PARTIDOS PELO TERRITÓRIO</span>
          <h3>Quem domina o interior e quem cresce nas cidades maiores</h3>
        </div>
      </header>

      <div className="tr-surface-box">
        <div className="tr-filter-bar">
          <div className="tr-tabs" role="tablist" aria-label="Ano">
            {[2024, 2022].map((y) => (
              <button
                type="button"
                role="tab"
                key={y}
                aria-selected={year === y}
                onClick={() => onYear(y)}
              >
                {y}
              </button>
            ))}
          </div>

          <div className="tr-pills" role="tablist" aria-label="Cargo">
            {OFFICES[year].map(([val, label]) => (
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

          <MetricPills value={metric} onChange={onMetric} />

          <select
            className="tr-uf-select"
            value={uf}
            onChange={(e) => onUf(e.target.value)}
            aria-label="Filtrar estado"
          >
            <option value="">Todos os 6 estados</option>
            {states.map((s) => (
              <option key={s.uf} value={s.uf}>
                {s.nome}
              </option>
            ))}
          </select>
        </div>

        <Status query={{ loading, error }} retry={retry} label="Calculando força dos partidos…" />

        {!loading && topSix.length > 0 && (
          <div className="tr-two-col">
            {/* Coluna Esquerda: As 6 maiores siglas comparadas nas 3 faixas */}
            <div>
              <div className="tr-legend-row">
                <span className="tr-box-title">Clique em um partido para inspecionar</span>
                <span className="tr-band-key">
                  <i>1</i> {bandNames[0]} · <i>2</i> {bandNames[1]} · <i>3</i> {bandNames[2]}
                </span>
              </div>

              <ul className="tr-party-compare-list">
                {topSix.map((p) => {
                  const isPicked = selected?.party === p.party;
                  return (
                    <li key={p.party} style={partyStyle(p.party)}>
                      <button
                        type="button"
                        className={isPicked ? 'is-selected' : ''}
                        aria-pressed={isPicked}
                        onClick={() => onParty(p.party)}
                      >
                        <span className="tr-party-pill">{p.party}</span>

                        <span className="tr-three-steps">
                          {[0, 1, 2].map((bIdx) => {
                            const v = p.groups[bIdx]?.value;
                            return (
                              <span className="tr-step-cell" key={bIdx}>
                                <small>{bIdx + 1}</small>
                                <i>
                                  <b
                                    style={{
                                      width: `${known(v) ? Math.min(100, (v / maxShare) * 100) : 0}%`,
                                    }}
                                  />
                                </i>
                                <strong>{known(v) ? pct(v, 0) : '—'}</strong>
                              </span>
                            );
                          })}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Coluna Direita: Cartão com Adesivo da Sigla Selecionada */}
            {selected && (
              <div
                className="tr-party-spotlight"
                style={partyStyle(selected.party)}
                aria-live="polite"
              >
                <div className="tr-ps-header">
                  <div className="tr-big-sticker">
                    <b>{selected.party}</b>
                  </div>
                  <div>
                    <span className="tr-kicker">DESEMPENHO POR FAIXA ({year})</span>
                    <h4>{selected.party}</h4>
                    <p>{compact(selected.votes)} votos somados neste recorte</p>
                  </div>

                  <select
                    className="tr-more-party-select"
                    value={selected.party}
                    onChange={(e) => onParty(e.target.value)}
                    aria-label="Escolher outro partido"
                  >
                    {profiles.map((p) => (
                      <option key={p.party} value={p.party}>
                        {p.party}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="tr-ps-bands">
                  {[0, 1, 2].map((bIdx) => {
                    const g = selected.groups[bIdx];
                    const val = g?.value;
                    const presenceCities = g?.municipios_com_votos ?? 0;
                    const totalCities = g?.municipios ?? 0;
                    return (
                      <div className="tr-ps-row" key={bIdx}>
                        <div className="tr-ps-row-top">
                          <strong>{bandNames[bIdx]}</strong>
                          <b>{known(val) ? pct(val, 1) + ' dos votos' : 'Sem cidades'}</b>
                        </div>
                        <div className="tr-ps-bar">
                          <i
                            style={{
                              width: `${known(val) ? Math.min(100, (val / maxShare) * 100) : 0}%`,
                            }}
                          />
                        </div>
                        {totalCities > 0 && (
                          <small>
                            Recebeu votos em {num(presenceCities)} de {num(totalCities)} cidades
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
      </div>
    </section>
  );
}

/* ───────────── 4. MAPA INTERATIVO + CARTÃO-POSTAL DA CIDADE (2 COLUNAS) ───────────── */

function mapBinsForMode(mode) {
  if (mode === 'pib_pc')
    return {
      breaks: [18000, 30000, 50000, 80000],
      legend: ['Até R$ 18 mil', '18–30 mil', '30–50 mil', '50–80 mil', 'R$ 80 mil+'],
      fmt: (v) => (known(v) ? `R$ ${compact(v)}` : 'Sem dado'),
    };
  if (mode === 'idhm')
    return {
      breaks: [0.58, 0.64, 0.7, 0.75],
      legend: ['< 0,58', '0,58–0,64', '0,64–0,70', '0,70–0,75', '0,75+'],
      fmt: (v) => (known(v) ? num(v, 3) : 'Sem dado'),
    };
  if (mode === 'participacao_partido')
    return {
      breaks: [5, 12, 22, 35],
      legend: ['< 5%', '5–12%', '12–22%', '22–35%', '35%+'],
      fmt: (v) => pct(v, 1),
    };
  return {
    breaks: [14, 18, 22, 26],
    legend: ['< 14%', '14–18%', '18–22%', '22–26%', '26%+'],
    fmt: (v) => pct(v, 1),
  };
}

function colorForValue(val, breaks) {
  if (!known(val)) return '#ded8c8';
  let idx = 0;
  for (const b of breaks) if (val >= b) idx += 1;
  return MAP_PALETTE[idx];
}

function TerritoryMapAndPostcard({
  rows,
  year,
  cargo,
  uf,
  onUf,
  activeParty,
  loading,
  error,
  retry,
  onGo,
  innerRef,
}) {
  const [mapMode, setMapMode] = useState('abstencao');
  const [cityId, setCityId] = useState('');
  const [search, setSearch] = useState('');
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

  const geo = geoState.source === source ? geoState.geo : null;
  const pathGen = useMemo(
    () =>
      geo
        ? geoPath(
            geoMercator().fitExtent(
              [
                [18, 16],
                [542, 384],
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
  const extremes = useMemo(
    () =>
      cityExtremes(
        rows,
        mapMode === 'participacao_partido' ? 'participacao_partido' : 'abstencao',
        3,
      ),
    [rows, mapMode],
  );

  const filteredCities = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    const base = q
      ? rows.filter((r) => `${r.nome} ${r.uf}`.toLocaleLowerCase('pt-BR').includes(q))
      : rows;
    return [...base].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [rows, search]);

  const activeCity = cityLookup.get(String(cityId)) || extremes.highest[0] || rows[0] || null;

  const sizeBandIdx = activeCity ? profileBand(activeCity.populacao, 'populacao') : null;
  const sizeLabel = sizeBandIdx != null ? BAND_TITLES.populacao[sizeBandIdx][0] : 'Município';

  return (
    <section className="tr-block" id="tr-mapa" ref={innerRef}>
      <header className="tr-block-head">
        <div>
          <span className="tr-kicker">MAPA E CARTÃO DA CIDADE</span>
          <h3>Explore cada estado e consulte o retrato de qualquer município</h3>
        </div>
      </header>

      <div className="tr-surface-box">
        <div className="tr-filter-bar">
          <div className="tr-pills" role="tablist" aria-label="Colorir mapa por">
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

          <div className="tr-uf-pills" role="radiogroup" aria-label="Estado no mapa">
            <button
              type="button"
              role="radio"
              aria-checked={!uf}
              onClick={() => {
                onUf('');
                setCityId('');
              }}
            >
              6 Estados
            </button>
            {states.map((s) => (
              <button
                type="button"
                role="radio"
                key={s.uf}
                aria-checked={uf === s.uf}
                onClick={() => {
                  onUf(s.uf);
                  setCityId('');
                }}
              >
                {s.uf}
              </button>
            ))}
          </div>
        </div>

        <Status query={{ loading, error }} retry={retry} />

        {!loading && rows.length > 0 && (
          <div className="tr-two-col">
            {/* Coluna Esquerda: Mapa Interativo + Extremos */}
            <div className="tr-map-card">
              <div className="tr-map-top">
                <span className="tr-box-title">
                  {uf
                    ? `${stateName(uf)} — clique em um município`
                    : 'Clique em um dos 6 estados em destaque para abrir suas cidades'}
                </span>
                {uf && (
                  <button type="button" className="tr-back-map" onClick={() => onUf('')}>
                    ← Ver 6 estados
                  </button>
                )}
              </div>

              <div className="tr-map-canvas">
                {!geo ? (
                  <p className="tr-map-loading">
                    {geoState.error ? 'Malha geográfica indisponível.' : 'Abrindo mapa…'}
                  </p>
                ) : (
                  <svg
                    viewBox="0 0 560 400"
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
                        return (
                          <path
                            key={stateCode || i}
                            d={pathGen(feat) || ''}
                            fill={inScope ? colorForValue(val, bins.breaks) : '#ece6d8'}
                            stroke="#ffffff"
                            strokeWidth={inScope ? 1.4 : 0.7}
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
                      const val = cityRow?.[mapMode];
                      const isPicked = activeCity && String(activeCity.id) === mId;

                      return (
                        <path
                          key={mId || i}
                          d={pathGen(feat) || ''}
                          fill={colorForValue(val, bins.breaks)}
                          stroke={isPicked ? '#e9b931' : '#ffffff'}
                          strokeWidth={isPicked ? 2.2 : 0.45}
                          className="is-clickable"
                          onClick={() => cityRow && setCityId(String(cityRow.id))}
                        >
                          <title>
                            {cityRow ? `${cityRow.nome}: ${bins.fmt(val)}` : 'Município'}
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

              {extremes.highest.length > 0 && (
                <div className="tr-extremes-row">
                  <div>
                    <small>Maiores taxas aqui</small>
                    <div className="tr-ext-chips">
                      {extremes.highest.slice(0, 2).map((c) => (
                        <button type="button" key={c.id} onClick={() => setCityId(String(c.id))}>
                          {c.nome}/{c.uf} ·{' '}
                          <b>
                            {pct(
                              mapMode === 'participacao_partido'
                                ? c.participacao_partido
                                : c.abstencao,
                            )}
                          </b>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <small>Menores taxas aqui</small>
                    <div className="tr-ext-chips">
                      {extremes.lowest.slice(0, 2).map((c) => (
                        <button type="button" key={c.id} onClick={() => setCityId(String(c.id))}>
                          {c.nome}/{c.uf} ·{' '}
                          <b>
                            {pct(
                              mapMode === 'participacao_partido'
                                ? c.participacao_partido
                                : c.abstencao,
                            )}
                          </b>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Coluna Direita: Busca + Cartão-Postal da Cidade */}
            <div className="tr-postcard-wrap">
              <div className="tr-city-picker">
                <input
                  type="search"
                  placeholder="Buscar cidade pelo nome…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Filtrar cidades pelo nome"
                />
                <select
                  value={activeCity ? String(activeCity.id) : ''}
                  onChange={(e) => setCityId(e.target.value)}
                  aria-label="Selecionar município"
                >
                  {filteredCities.slice(0, 300).map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.nome} ({c.uf})
                    </option>
                  ))}
                </select>
              </div>

              {activeCity && (
                <article className="tr-postcard" aria-live="polite">
                  <div className="tr-postcard-head">
                    <div>
                      <span className="tr-postal-stamp">
                        {activeCity.uf} · {sizeLabel}
                      </span>
                      <h4>{activeCity.nome}</h4>
                    </div>
                    <span className="tr-year-seal">{year}</span>
                  </div>

                  <div className="tr-postcard-highlights">
                    <div className="tr-ph-box is-warm">
                      <small>Não foram votar ({year})</small>
                      <strong>{pct(activeCity.abstencao)}</strong>
                      <span>{compact(activeCity.abstencoes)} ausentes</span>
                    </div>

                    {activeParty && (
                      <div className="tr-ph-box" style={partyStyle(activeParty)}>
                        <small>Votos no {activeParty}</small>
                        <strong>{pct(activeCity.participacao_partido)}</strong>
                        <span>
                          {compact(activeCity.votos_partido)} de {compact(activeCity.votos_validos)}
                        </span>
                      </div>
                    )}
                  </div>

                  <dl className="tr-postcard-facts">
                    <div>
                      <dt>População (Censo 2022)</dt>
                      <dd>{num(activeCity.populacao)} moradores</dd>
                    </div>
                    <div>
                      <dt>Eleitores aptos ({year})</dt>
                      <dd>{num(activeCity.aptos)} eleitores</dd>
                    </div>
                    <div>
                      <dt>PIB por pessoa (2022)</dt>
                      <dd>
                        {known(activeCity.pib_pc) ? `R$ ${num(activeCity.pib_pc, 0)}` : 'Sem dado'}
                      </dd>
                    </div>
                    <div>
                      <dt>IDHM (Censo 2010)</dt>
                      <dd>{known(activeCity.idhm) ? num(activeCity.idhm, 3) : 'Sem dado'}</dd>
                    </div>
                  </dl>

                  {onGo && (
                    <button
                      type="button"
                      className="tr-open-city-btn"
                      onClick={() =>
                        onGo('territorios', 'municipio', '', {
                          uf: activeCity.uf,
                          municipioId: activeCity.id,
                          municipioNome: activeCity.nome,
                        })
                      }
                    >
                      Abrir ficha completa do município →
                    </button>
                  )}
                </article>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────────────── COMPONENTE PRINCIPAL (Q3 · TERRITÓRIO) ───────────────────── */

export default function TerritorioStory({ onGo, embedded = false }) {
  const [year, setYear] = useState(2024);
  const [cargo, setCargo] = useState('VEREADOR');
  const [uf, setUf] = useState('');
  const [metric, setMetric] = useState('populacao');
  const [party, setParty] = useState('');
  const [stateCardUf, setStateCardUf] = useState('RJ');
  const [revision, setRevision] = useState(0);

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
    setCargo(OFFICES[nextYear][0][0]);
  };

  const before = useRead(
    '/pesquisa/3',
    { ano: 2022, cargo: 'DEPUTADO FEDERAL', metric: 'populacao', target: 'abstencao' },
    revision,
  );
  const after = useRead(
    '/pesquisa/3',
    { ano: 2024, cargo: 'VEREADOR', metric: 'populacao', target: 'abstencao' },
    revision,
  );

  // Panorama party stickers across all 6 states for the selected year + metric
  const overviewProfileQuery = useRead(
    '/pesquisa/3/partidos-perfil',
    {
      ano: year,
      cargo: year === 2024 ? 'VEREADOR' : 'DEPUTADO FEDERAL',
      uf: '',
      metric,
      porte: '',
    },
    revision,
  );
  const overviewProfiles = useMemo(
    () => partyProfiles(overviewProfileQuery.data?.rows || []),
    [overviewProfileQuery.data],
  );
  const bandLeaders = useMemo(() => topPartiesByBand(overviewProfiles, 3), [overviewProfiles]);

  // Filtered party profiles for Block 03
  const profileQuery = useRead(
    '/pesquisa/3/partidos-perfil',
    { ano: year, cargo, uf, metric, porte: '' },
    revision,
  );
  const profiles = useMemo(() => partyProfiles(profileQuery.data?.rows || []), [profileQuery.data]);
  const activeParty = profiles.find((p) => p.party === party)?.party || profiles[0]?.party || '';

  // Municipal rows for Block 04 (map & postcard)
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
          ← As dez perguntas
        </button>
      )}

      <header className="tr-header">
        <div>
          <span className="tr-kicker">CE · MA · MS · RJ · RN · RS · 1.236 CIDADES</span>
          <h1>
            Na cidade pequena, quase todos votam. <em>Na grande, 1 em 4 falta.</em>
          </h1>
        </div>

        <nav className="tr-nav" aria-label="Atalhos">
          <a href="#tr-estados">Estados</a>
          <a href="#tr-partidos">Partidos</a>
          <a href="#tr-mapa">Mapa e Cidades</a>
        </nav>
      </header>

      <Status query={before} retry={retry} />
      <Status query={after} retry={retry} />

      {before.data && after.data && (
        <>
          <TerritoryOverview
            before={before.data.rows || []}
            after={after.data.rows || []}
            year={year}
            onYear={changeYear}
            metric={metric}
            onMetric={setMetric}
            bandLeaders={bandLeaders}
            onPickParty={(sigla) => {
              setParty(sigla);
              scrollTo(partidosRef);
            }}
          />

          <StateStickersSection
            beforeRows={before.data.rows || []}
            afterRows={after.data.rows || []}
            year={year}
            selectedUf={stateCardUf}
            onSelectUf={setStateCardUf}
            onJumpMap={(chosenUf) => {
              setUf(chosenUf);
              scrollTo(mapaRef);
            }}
          />
        </>
      )}

      <PartyTerritorySection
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

      <TerritoryMapAndPostcard
        rows={local.data?.rows || []}
        year={year}
        cargo={cargo}
        uf={uf}
        onUf={setUf}
        activeParty={activeParty}
        loading={Boolean(local.loading)}
        error={Boolean(local.error)}
        retry={retry}
        onGo={onGo}
        innerRef={mapaRef}
      />

      <footer className="tr-footer">
        <details>
          <summary>Fontes, anos de referência e limites da leitura</summary>
          <p>
            Cobertura: 1.236 municípios de CE, MA, MS, RJ, RN e RS nas eleições regulares de 2022 e
            2024. População e PIB por pessoa referem-se a 2022 (IBGE/SIDRA 5938; PIB municipal
            dividido pela população não equivale à renda domiciliar); o IDHM tem referência no Censo
            2010 (ausente em Paraíso das Águas/MS e Pinto Bandeira/RS). Votos partidários somam
            votos nominais e de legenda no 1º turno. Os padrões comparam municípios e não provam o
            comportamento individual de um eleitor.
          </p>
        </details>
      </footer>
    </div>
  );
}
