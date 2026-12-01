import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../data/client.js';
import { states } from '../data/catalog.js';
import { legendaNames as names, hasNumber } from '../data/legenda.js';
import {
  classifyPartyArchetypes,
  compactNumber,
  hemicycleLayout,
  officeStory,
  oneIn,
  partyStory,
  stateDriverSummary,
  stateStickers,
  summarizeBenchAndPool,
} from '../data/legendaRelato.js';
import { partyColors, partyStyle } from '../catalog/partyColors.js';
import Portrait from '../catalog/Portrait.jsx';
import './legenda-relato.css';

const OFFICES = ['DEPUTADO FEDERAL', 'DEPUTADO ESTADUAL', 'VEREADOR'];
const UFS = states.map((s) => s.uf);
const YEARS_BY_CARGO = {
  'DEPUTADO FEDERAL': [2022, 2018],
  'DEPUTADO ESTADUAL': [2022, 2018],
  VEREADOR: [2024, 2020],
};
const CAPITALS = [
  { uf: 'CE', id: '2304400', nome: 'Fortaleza' },
  { uf: 'MA', id: '2111300', nome: 'São Luís' },
  { uf: 'MS', id: '5002704', nome: 'Campo Grande' },
  { uf: 'RJ', id: '3304557', nome: 'Rio de Janeiro' },
  { uf: 'RN', id: '2408102', nome: 'Natal' },
  { uf: 'RS', id: '4314902', nome: 'Porto Alegre' },
];

const pct = (v, digits = 1) =>
  hasNumber(v)
    ? Number(v).toLocaleString('pt-BR', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }) + '%'
    : 'sem dado';

const stateName = (uf) => states.find((s) => s.uf === uf)?.nome || uf;

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function useRead(path, params, enabled, revision) {
  const key = JSON.stringify([path, params, enabled, revision]);
  const [value, setValue] = useState({ key: null, data: null, error: false });
  useEffect(() => {
    const controller = new AbortController();
    setValue({ key, data: null, error: false });
    if (!enabled) return () => controller.abort();
    request(path + '?' + new URLSearchParams(params), {
      signal: controller.signal,
      timeout: 45000,
    })
      .then((data) => !controller.signal.aborted && setValue({ key, data, error: false }))
      .catch(() => !controller.signal.aborted && setValue({ key, data: null, error: true }));
    return () => controller.abort();
  }, [key]);
  return value.key === key
    ? { ...value, loading: enabled && !value.data && !value.error }
    : { data: null, error: false, loading: enabled };
}

function usePlenaryDisputes({ ano, cargo, uf, municipio, revision, disabled = false }) {
  const isMunicipal = cargo === 'VEREADOR';
  const enabled = !disabled && Boolean(ano && (!isMunicipal || (uf && municipio)));
  const targets = isMunicipal ? [uf] : uf ? [uf] : UFS;
  const key = JSON.stringify([ano, cargo, targets, isMunicipal ? municipio : '', revision]);
  const [state, setState] = useState({ key: null, seats: [], error: false, loading: false });

  useEffect(() => {
    const controller = new AbortController();
    setState({ key, seats: [], error: false, loading: enabled });
    if (!enabled) return () => controller.abort();

    Promise.all(
      targets.map((targetUf) =>
        request(
          '/legenda-investigacao/disputa?' +
            new URLSearchParams({
              ano,
              cargo,
              uf: targetUf,
              municipio: isMunicipal ? municipio : '',
            }),
          { signal: controller.signal, timeout: 45000 },
        ).then((res) => ({ uf: targetUf, partidos: res.partidos || [] })),
      ),
    )
      .then((results) => {
        if (controller.signal.aborted) return;
        const collected = [];
        for (const group of results) {
          for (const party of group.partidos) {
            for (const person of party.eleitos || []) {
              collected.push({
                ...person,
                partido: person.partido || party.partido || 'Sem sigla',
                uf: group.uf,
              });
            }
          }
        }
        setState({ key, seats: collected, error: false, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, seats: [], error: true, loading: false });
      });

    return () => controller.abort();
  }, [key]);

  return state.key === key ? state : { seats: [], error: false, loading: enabled };
}

function Status({ query, retry, label = 'Carregando…' }) {
  if (query.loading)
    return (
      <p className="vj-status" role="status">
        <span className="vj-pulse" aria-hidden="true" />
        {label}
      </p>
    );
  if (query.error)
    return (
      <p className="vj-status is-error" role="alert">
        Não foi possível carregar agora.{' '}
        <button type="button" onClick={retry}>
          Tentar de novo
        </button>
      </p>
    );
  return null;
}

function personHref(person, year) {
  if (!person?.id && !person?.id_candidato) return undefined;
  return (
    '#' +
    new URLSearchParams({
      page: 'candidatos',
      story: 'perfil',
      q1_pessoaId: String(person.id_candidato || ''),
      q1_candidaturaId: String(person.id || ''),
      q1_ano: String(year || ''),
    })
  );
}

function seatHowLabel(resultado) {
  const upper = String(resultado || '').toUpperCase();
  if (upper.includes('QP')) return 'Eleito pelo quociente do partido';
  if (upper.includes('MÉDIA') || upper.includes('MEDIA'))
    return 'Eleito pela sobra/média do partido';
  return 'Eleito';
}

function OfficeTabs({ value, onChange, label }) {
  return (
    <div className="vj-tabs" role="tablist" aria-label={label}>
      {OFFICES.map((c) => (
        <button
          type="button"
          role="tab"
          key={c}
          aria-selected={c === value}
          onClick={() => onChange(c)}
        >
          {names[c]}
        </button>
      ))}
    </div>
  );
}

/* ───────────────────── 1. PANORAMA DOS 3 CARGOS (3 COLUNAS LIMPAS) ───────────────────── */

function WaffleHundred({ rate, label }) {
  if (!hasNumber(rate)) return null;
  const full = Math.floor(rate);
  const partial = Math.round((rate - full) * 100);
  return (
    <div className="vj-waffle" role="img" aria-label={`${label}: ${pct(rate, 1)} só no partido`}>
      {Array.from({ length: 100 }, (_, i) => {
        const state = i < full ? 'is-full' : i === full && partial >= 20 ? 'is-part' : '';
        return (
          <i
            key={i}
            className={state}
            style={state === 'is-part' ? { '--part': partial + '%' } : undefined}
          />
        );
      })}
    </div>
  );
}

export function PanoramaSection({ stories, onPickCargo, onPickYear }) {
  return (
    <section className="vj-panorama" aria-label="Resumo dos cargos proporcionais">
      <div className="vj-pano-grid">
        {stories.map((story) => (
          <PanoramaCard
            key={story.cargo}
            story={story}
            onPickCargo={onPickCargo}
            onPickYear={onPickYear}
          />
        ))}
      </div>
    </section>
  );
}

function PanoramaCard({ story, onPickCargo, onPickYear }) {
  const points = story.series || [story.before, story.after].filter(Boolean);
  const [chosen, setChosen] = useState(null);
  const index = Math.max(
    0,
    points.findIndex((p) => p.ano === chosen),
  );
  const selectedIndex =
    chosen != null && points.some((p) => p.ano === chosen) ? index : points.length - 1;
  const after = points[selectedIndex],
    before = points[selectedIndex - 1];
  const delta = before?.rate != null && after?.rate != null ? after.rate - before.rate : null;
  const ratioAfter = after && oneIn(after.rate);
  return (
    <article className="vj-pano-card">
      <div className="vj-pano-card-top">
        <strong className="vj-office-pill">{names[story.cargo] || story.cargo}</strong>
        {delta != null && (
          <span className={'vj-trend-pill ' + (delta < 0 ? 'is-down' : 'is-up')}>
            {delta < 0 ? '↓ Caiu' : '↑ Subiu'}
          </span>
        )}
      </div>
      {!!story.series?.length && (
        <div className="vj-pano-years" aria-label={`Anos de ${names[story.cargo] || story.cargo}`}>
          {points.map((p) => (
            <button
              type="button"
              key={p.ano}
              aria-pressed={p.ano === after?.ano}
              onClick={() => {
                setChosen(p.ano);
                onPickYear?.(story.cargo, p.ano);
              }}
            >
              {p.ano}
            </button>
          ))}
        </div>
      )}
      {after ? (
        <>
          <div className="vj-pano-rates">
            {before && (
              <>
                <div className="vj-rate-col is-old">
                  <small>{before.ano}</small>
                  <strong>{pct(before.rate, 1)}</strong>
                </div>
                <span className="vj-rate-arrow" aria-hidden="true">
                  →
                </span>
              </>
            )}
            <div className="vj-rate-col is-new">
              <small>{after.ano}</small>
              <strong>{pct(after.rate, 1)}</strong>
            </div>
          </div>
          {ratioAfter && (
            <p className="vj-human-ratio">
              Em {after.ano}, <b>{ratioAfter.text}</b> votos
            </p>
          )}
          <div className="vj-waffle-box">
            <WaffleHundred rate={after.rate} label={names[story.cargo] || story.cargo} />
            <small>De cada 100 votos, os amarelos foram só no partido</small>
          </div>
          <button
            type="button"
            className="vj-card-link"
            onClick={() => {
              onPickCargo(story.cargo);
              if (chosen != null) onPickYear?.(story.cargo, chosen);
            }}
          >
            Ver partidos →
          </button>
        </>
      ) : (
        <p className="vj-empty">Sem comparação disponível.</p>
      )}
    </article>
  );
}

/* ───────────────────── 2. MURAL DE ADESIVOS DOS 6 ESTADOS (2 COLUNAS) ───────────────────── */

export function StateStickerWall({
  stickers,
  rowsByCargo,
  onExploreSlice,
  offices = OFFICES,
  ufs = UFS,
  stateNames = {},
}) {
  const valid = stickers.filter((s) => s.delta !== null);
  const fellCount = valid.filter((s) => s.delta < 0).length;
  const exception = valid.find((s) => s.delta > 0) || valid[0];

  const [inspected, setInspected] = useState(null);
  const active =
    inspected ||
    (exception
      ? { cargo: exception.cargo, uf: exception.uf }
      : stickers[0]
        ? { cargo: stickers[0].cargo, uf: stickers[0].uf }
        : { cargo: 'DEPUTADO FEDERAL', uf: 'CE' });

  const driver = useMemo(
    () => stateDriverSummary(rowsByCargo[active.cargo] || [], active.uf),
    [rowsByCargo, active.cargo, active.uf],
  );

  return (
    <section className="vj-block" id="vj-estados">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">POR ESTADO</span>
          <h3>
            {valid.length
              ? `Caiu em ${fellCount} de ${valid.length} comparações disponíveis`
              : 'Nas UFs disponíveis'}
          </h3>
        </div>
        <small className="vj-hint">Clique em um adesivo para ver os detalhes</small>
      </header>

      <div className="vj-two-col-wide">
        <div
          className={'vj-wall-board' + (ufs.length > 8 ? ' is-national' : '')}
          style={{ '--uf-count': ufs.length }}
        >
          <div className="vj-wall-head" aria-hidden="true">
            <span />
            {ufs.map((u) => (
              <b key={u}>{u}</b>
            ))}
          </div>
          {offices.map((cargo) => {
            const row = stickers.filter((s) => s.cargo === cargo);
            return (
              <div
                className="vj-wall-row"
                key={cargo}
                role="group"
                aria-label={names[cargo] || cargo}
              >
                <div className="vj-wall-cargo">
                  <strong>{names[cargo] || cargo}</strong>
                  {row[0]?.y1 && (
                    <small>
                      {row[0].y1} → {row[0].y2}
                    </small>
                  )}
                </div>
                {row.map((s, idx) => {
                  const isUp = s.delta !== null && s.delta >= 0;
                  const isSelected = active.cargo === s.cargo && active.uf === s.uf;
                  const peel = s.delta !== null && s.delta < 0 ? Math.min(28, 7 + -s.delta * 4) : 0;
                  return (
                    <button
                      type="button"
                      key={s.uf}
                      aria-pressed={isSelected}
                      className={
                        'vj-uf-sticker' +
                        (s.delta === null ? ' is-empty' : isUp ? ' is-up' : ' is-down') +
                        (isSelected ? ' is-selected' : '')
                      }
                      style={{
                        '--peel': peel + 'px',
                        '--tilt': ((idx * 31 + cargo.length * 7) % 7) - 3 + 'deg',
                      }}
                      onClick={() => setInspected({ cargo: s.cargo, uf: s.uf })}
                    >
                      {isUp && <em className="vj-uf-flag">Subiu</em>}
                      <b>{s.uf}</b>
                      <span>{pct(s.after)}</span>
                      {hasNumber(s.before) && <small>era {pct(s.before)}</small>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {driver && (
          <aside className="vj-side-card" aria-live="polite">
            <span className="vj-kicker">{stateNames[active.uf] || stateName(active.uf)}</span>
            <h4>{names[active.cargo] || active.cargo}</h4>

            {driver.before && driver.after && (
              <div className="vj-side-compare">
                <span>
                  Em {driver.y1}: <b>{pct(driver.before.rate)}</b>
                </span>
                <span>→</span>
                <span className={driver.delta >= 0 ? 'is-up' : 'is-down'}>
                  Em {driver.y2}: <b>{pct(driver.after.rate)}</b>
                </span>
              </div>
            )}

            <p className="vj-side-label">Partidos mais votados no número ({driver.y2})</p>
            <ul className="vj-mini-list">
              {driver.topLegenda.slice(0, 3).map((p) => (
                <li key={p.partido} style={partyStyle(p.partido)}>
                  <span className="vj-party-pill">{p.partido}</span>
                  <div>
                    <strong>{compactNumber(p.legenda)} votos só na sigla</strong>
                    <small>{pct(p.rate)} dos votos do partido</small>
                  </div>
                </li>
              ))}
            </ul>

            <button
              type="button"
              className="vj-primary-btn"
              onClick={() => onExploreSlice(active.cargo, active.uf, driver.y2)}
            >
              Ver plenário de {active.uf} ↓
            </button>
          </aside>
        )}
      </div>
    </section>
  );
}

/* ───────────────────── 3. CARTELA DE ADESIVOS DOS PARTIDOS (2 COLUNAS) ───────────────────── */

function PartyRowSimple({ party, mode }) {
  const val = mode === 'candidate' ? 100 - party.rate : party.rate;
  return (
    <li className="vj-simple-party" style={partyStyle(party.partido)}>
      <span className="vj-party-pill">{party.partido}</span>
      <div className="vj-simple-bar">
        <i
          className={mode === 'candidate' ? 'is-candidate' : 'is-legenda'}
          style={{ width: `${Math.max(2, val)}%` }}
        />
      </div>
      <strong>{pct(val, 0)}</strong>
    </li>
  );
}

export function PartyStickerSection({ story, cargo, setCargo, hideOfficeTabs = false }) {
  const top = story.parties.filter((p) => p.legenda > 0).slice(0, 9);
  const rest = story.parties.slice(top.length).filter((p) => p.legenda > 0);
  const restShare = rest.reduce((s, p) => s + (p.share || 0), 0);
  const maxShare = Math.max(1, ...top.map((p) => p.share || 0));
  const [selectedSigla, setSelectedSigla] = useState('');
  const [a, b] = top;

  const activeParty = story.parties.find((p) => p.partido === selectedSigla) || top[0] || null;
  const archetypes = useMemo(
    () => classifyPartyArchetypes(story.parties, story.overallRate),
    [story.parties, story.overallRate],
  );
  const partyLoyal = [...archetypes.bandeira, ...archetypes.marcaENome]
    .sort((x, y) => y.rate - x.rate)
    .slice(0, 4);

  return (
    <section className="vj-block" id="vj-partidos">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">OS PARTIDOS</span>
          <h3>
            {a && b
              ? `${a.partido} e ${b.partido} concentram metade dos votos no número`
              : 'Quem recebe o voto na sigla'}
          </h3>
        </div>
        {!hideOfficeTabs && (
          <OfficeTabs value={cargo} onChange={setCargo} label="Cargo dos partidos" />
        )}
      </header>

      <div className="vj-two-col">
        {/* Coluna 1: Cartela de Adesivos Redondos */}
        <div className="vj-sticker-sheet">
          <p className="vj-box-title">Fatia de todo voto dado só na sigla</p>

          <div className="vj-praguinhas" role="list">
            {top.map((p, i) => {
              const size = Math.round(62 + 94 * Math.sqrt((p.share || 0) / maxShare));
              const isPicked = activeParty?.partido === p.partido;
              return (
                <button
                  type="button"
                  role="listitem"
                  key={p.partido}
                  className={'vj-praguinha' + (isPicked ? ' is-picked' : '')}
                  style={{
                    ...partyStyle(p.partido),
                    '--size': size + 'px',
                    '--tilt': ((i * 47) % 11) - 5 + 'deg',
                  }}
                  onClick={() => setSelectedSigla(p.partido)}
                  aria-pressed={isPicked}
                >
                  <span>
                    <b>{p.partido}</b>
                    <small>{pct(p.share, 0)}</small>
                  </span>
                </button>
              );
            })}
            {rest.length > 0 && (
              <div className="vj-praguinha is-rest" role="listitem" style={{ '--size': '70px' }}>
                <span>
                  <b>+{rest.length}</b>
                  <small>{pct(restShare, 0)}</small>
                </span>
              </div>
            )}
          </div>

          {activeParty && (
            <div className="vj-picked-bar" style={partyStyle(activeParty.partido)}>
              <span className="vj-party-pill">{activeParty.partido}</span>
              <span>
                <b>{compactNumber(activeParty.legenda)}</b> votos só no número (
                <b>{pct(activeParty.share, 0)}</b> de tudo)
              </span>
            </div>
          )}
        </div>

        {/* Coluna 2: Voto no Número vs Voto no Candidato */}
        <div className="vj-contrast-stack">
          <div className="vj-contrast-card">
            <p className="vj-box-title">Onde o eleitor mais vota só no número</p>
            <ul>
              {partyLoyal.map((p) => (
                <PartyRowSimple key={p.partido} party={p} mode="legenda" />
              ))}
            </ul>
          </div>

          <div className="vj-contrast-card">
            <p className="vj-box-title">Grandes partidos em que quase todos votam na pessoa</p>
            <ul>
              {archetypes.nomes.slice(0, 4).map((p) => (
                <PartyRowSimple key={p.partido} party={p} mode="candidate" />
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────── 4. PLENÁRIO DE CADEIRAS: TODAS AS VAGAS DE UMA VEZ SÓ ───────────── */

export function PlenaryExplorer({
  cargo,
  setCargo,
  ano,
  setAno,
  uf,
  setUf,
  town,
  setTown,
  revision,
  retry,
  innerRef,
  native,
}) {
  const [selectedParty, setSelectedParty] = useState('');
  const [activeSeatId, setActiveSeatId] = useState('');
  const [partyPage, setPartyPage] = useState(0);

  const isMunicipal = cargo === 'VEREADOR' || (native && cargo === 'PREFEITO');
  const allowedYears = native?.years || YEARS_BY_CARGO[cargo] || [2022, 2018];
  const effectiveYear = allowedYears.includes(Number(ano)) ? Number(ano) : allowedYears[0];
  const effectiveUf = native ? uf : isMunicipal ? uf || 'CE' : uf;
  const fallbackCapital = CAPITALS.find((c) => c.uf === effectiveUf)?.id || '2304400';
  const effectiveTown = native ? town : isMunicipal ? town || fallbackCapital : '';

  useEffect(() => {
    setSelectedParty('');
    setActiveSeatId('');
    setPartyPage(0);
  }, [cargo, effectiveYear, effectiveUf, effectiveTown, native?.scopeKey]);

  const legacyResumo = useRead(
    '/legenda-investigacao/resumo',
    { ano: effectiveYear, cargo, uf: effectiveUf, municipio: effectiveTown },
    !native,
    revision,
  );
  const legacyTowns = useRead(
    '/municipios',
    { uf: effectiveUf, limit: 1500 },
    isMunicipal && !native,
    revision,
  );
  const towns = native?.towns || legacyTowns;
  const resumo = native?.resumo || legacyResumo;
  const legacyPlenary = usePlenaryDisputes({
    ano: effectiveYear,
    cargo,
    uf: effectiveUf,
    municipio: effectiveTown,
    revision,
    disabled: !!native,
  });
  const plenary = native?.plenary || legacyPlenary;

  const bench = useMemo(
    () =>
      native ? { withSeats: native.benches } : summarizeBenchAndPool(resumo.data?.partidos || []),
    [resumo.data, native],
  );
  const partiesWithSeats = bench.withSeats;
  const pageCount = Math.ceil(partiesWithSeats.length / 6);
  const currentPage = Math.min(partyPage, Math.max(0, pageCount - 1));
  const shownParties = partiesWithSeats.slice(currentPage * 6, currentPage * 6 + 6);

  // Order seats contiguously by party bench size (largest to smallest), then by votes inside each party.
  const orderedSeats = useMemo(() => {
    const rankMap = new Map(partiesWithSeats.map((p, idx) => [p.partido, idx]));
    const counts = new Map();
    for (const s of plenary.seats) counts.set(s.partido, (counts.get(s.partido) || 0) + 1);

    return [...plenary.seats].sort((a, b) => {
      const ra = rankMap.has(a.partido) ? rankMap.get(a.partido) : 999;
      const rb = rankMap.has(b.partido) ? rankMap.get(b.partido) : 999;
      if (ra !== rb) return ra - rb;
      const ca = counts.get(a.partido) || 0;
      const cb = counts.get(b.partido) || 0;
      if (cb !== ca) return cb - ca;
      if (a.partido !== b.partido) return a.partido.localeCompare(b.partido, 'pt-BR');
      return (Number(b.votos) || 0) - (Number(a.votos) || 0);
    });
  }, [plenary.seats, partiesWithSeats]);

  const { points, dotRadius } = useMemo(() => hemicycleLayout(orderedSeats), [orderedSeats]);

  const visiblePool = selectedParty ? points.filter((p) => p.partido === selectedParty) : points;

  const activeSeat =
    points.find((p) => String(p.id) === String(activeSeatId)) ||
    visiblePool[0] ||
    points[0] ||
    null;

  const activeIndexInPool = activeSeat
    ? visiblePool.findIndex((p) => String(p.id) === String(activeSeat.id))
    : -1;

  const stepSeat = (dir) => {
    if (!visiblePool.length) return;
    const nextIdx =
      (Math.max(0, activeIndexInPool) + dir + visiblePool.length) % visiblePool.length;
    setActiveSeatId(String(visiblePool[nextIdx].id));
  };

  const changeCargo = (nextCargo) => {
    const nextYears = YEARS_BY_CARGO[nextCargo] || [2022, 2018];
    setCargo(nextCargo);
    if (!nextYears.includes(Number(ano))) setAno(nextYears[0]);
    if (nextCargo === 'VEREADOR') {
      const targetUf = uf || 'CE';
      setUf(targetUf);
      setTown(CAPITALS.find((c) => c.uf === targetUf)?.id || '2304400');
    } else {
      setTown('');
    }
  };

  const placeLabel = native
    ? native.placeLabel
    : isMunicipal
      ? (towns.data || []).find((t) => String(t.id) === String(effectiveTown))?.nome ||
        CAPITALS.find((c) => c.id === String(effectiveTown))?.nome ||
        effectiveUf
      : effectiveUf
        ? stateName(effectiveUf)
        : 'Todos os 6 estados';

  return (
    <section className="vj-block" id="vj-explorar" ref={innerRef}>
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">PLENÁRIO DE CADEIRAS</span>
          <h3>Partidos, vagas e quem foi eleito</h3>
        </div>
        <small className="vj-hint">
          Cada foto é uma pessoa eleita — selecione para ver os detalhes
        </small>
      </header>

      <div className="vj-explorer-box">
        {!native && (
          <div className="vj-filter-row">
            <OfficeTabs value={cargo} onChange={changeCargo} label="Cargo" />

            <div className="vj-tabs" role="tablist" aria-label="Ano da eleição">
              {allowedYears.map((y) => (
                <button
                  type="button"
                  role="tab"
                  key={y}
                  aria-selected={effectiveYear === y}
                  onClick={() => setAno(y)}
                >
                  {y}
                </button>
              ))}
            </div>

            <div className="vj-uf-pills" role="radiogroup" aria-label="Estado">
              {!isMunicipal && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={!effectiveUf}
                  onClick={() => {
                    setUf('');
                    setTown('');
                  }}
                >
                  Todos (6)
                </button>
              )}
              {states.map((s) => (
                <button
                  type="button"
                  role="radio"
                  key={s.uf}
                  aria-checked={effectiveUf === s.uf}
                  onClick={() => {
                    setUf(s.uf);
                    if (isMunicipal) {
                      setTown(CAPITALS.find((c) => c.uf === s.uf)?.id || '');
                    } else {
                      setTown('');
                    }
                  }}
                >
                  {s.uf}
                </button>
              ))}
            </div>

            {isMunicipal && (
              <select
                className="vj-city-select"
                value={effectiveTown}
                disabled={towns.loading || towns.error}
                onChange={(e) => setTown(e.target.value)}
                aria-label="Cidade"
              >
                {(towns.data || []).length === 0 && (
                  <option value={effectiveTown}>{placeLabel}</option>
                )}
                {(towns.data || []).map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.nome}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <Status query={plenary} retry={retry} label="Montando o plenário…" />
        {!plenary.loading && !plenary.error && points.length === 0 && (
          <p className="vj-status" role="status">
            {native?.message || 'Nenhuma pessoa eleita encontrada neste recorte.'}
          </p>
        )}

        {!plenary.loading && points.length > 0 && (
          <div className="vj-plenary-grid">
            {/* Coluna Esquerda: Bancadas por partido */}
            <div className="vj-bench-sidebar">
              <div className="vj-col-bar">
                <p className="vj-box-title">
                  Bancadas · {placeLabel} ({effectiveYear})
                </p>
                {selectedParty && (
                  <button
                    type="button"
                    className="vj-clear-chip"
                    onClick={() => {
                      setSelectedParty('');
                      setActiveSeatId('');
                    }}
                  >
                    {selectedParty} ×
                  </button>
                )}
              </div>

              <ul className="vj-clean-parties">
                {shownParties.map((p) => {
                  const isSelected = selectedParty === p.partido;
                  return (
                    <li key={p.partido} style={partyStyle(p.partido)}>
                      <button
                        type="button"
                        className={isSelected ? 'is-selected' : ''}
                        aria-pressed={isSelected}
                        onClick={() => {
                          const next = selectedParty === p.partido ? '' : p.partido;
                          setSelectedParty(next);
                          const firstSeat = points.find((s) => s.partido === next);
                          setActiveSeatId(firstSeat ? String(firstSeat.id) : '');
                        }}
                      >
                        <span className="vj-party-pill">{p.partido}</span>
                        <span className="vj-seat-dots-preview" aria-hidden="true">
                          {Array.from({ length: Math.min(12, p.cadeiras || 0) }, (_, i) => (
                            <i key={i} />
                          ))}
                          {(p.cadeiras || 0) > 12 && <small>+{p.cadeiras - 12}</small>}
                        </span>
                        <span className="vj-cp-nums">
                          <strong>
                            {p.cadeiras} {p.cadeiras === 1 ? 'vaga' : 'vagas'}
                          </strong>
                          <small>
                            {native?.applicable === false
                              ? 'Legenda não aplicável'
                              : `${pct(p.rate)} na sigla`}
                          </small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {pageCount > 1 && (
                <nav className="vj-bench-pages" aria-label="Páginas de partidos">
                  <button
                    type="button"
                    disabled={currentPage === 0}
                    onClick={() => setPartyPage(currentPage - 1)}
                    aria-label="Partidos anteriores"
                  >
                    ←
                  </button>
                  <span aria-live="polite">
                    {currentPage + 1} de {pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage === pageCount - 1}
                    onClick={() => setPartyPage(currentPage + 1)}
                    aria-label="Próximos partidos"
                  >
                    →
                  </button>
                </nav>
              )}
            </div>

            {/* Coluna Direita: Hemiciclo com TODAS as cadeiras + Adesivo de quem ocupa */}
            <div className="vj-hemicycle-stage">
              <div className="vj-hemicycle-wrap">
                <svg
                  className="vj-hemicycle-svg"
                  viewBox="0 0 600 315"
                  role="group"
                  aria-label={`Plenário com ${points.length} cadeiras eleitas`}
                >
                  {points.map((seat) => {
                    const dimmed = selectedParty && seat.partido !== selectedParty;
                    const isActive = activeSeat && String(activeSeat.id) === String(seat.id);
                    const color = partyColors[seat.partido] || '#174a8b';
                    const photoClip = `vj-seat-photo-${seat.uf}-${seat.id}`;
                    return (
                      <g
                        key={`${seat.uf}-${seat.id}`}
                        className={
                          'vj-seat-node' +
                          (dimmed ? ' is-dimmed' : '') +
                          (isActive ? ' is-active' : '')
                        }
                        transform={`translate(${seat.x}, ${seat.y})`}
                        tabIndex={dimmed ? -1 : 0}
                        role="button"
                        aria-label={`${seat.nome}, ${seat.partido} (${seat.uf}), ${compactNumber(seat.votos)} votos`}
                        onClick={() => setActiveSeatId(String(seat.id))}
                        onMouseEnter={() => {
                          if (!dimmed) setActiveSeatId(String(seat.id));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveSeatId(String(seat.id));
                          }
                        }}
                      >
                        <title>
                          {seat.nome} · {seat.partido} · {seat.uf}
                        </title>
                        {isActive && (
                          <circle
                            r={dotRadius + 4.5}
                            fill="none"
                            stroke="#e9b931"
                            strokeWidth="3"
                          />
                        )}
                        <circle
                          r={dotRadius}
                          fill={color}
                          stroke="#ffffff"
                          strokeWidth={dotRadius > 7 ? 1.8 : 1.2}
                        />
                        <text
                          textAnchor="middle"
                          dy=".35em"
                          fill="#fff"
                          fontSize={dotRadius * 0.8}
                          aria-hidden="true"
                          pointerEvents="none"
                        >
                          {String(seat.nome || '')
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((word) => word[0])
                            .join('')}
                        </text>
                        {seat.foto_url && (
                          <>
                            <defs>
                              <clipPath id={photoClip}>
                                <circle r={Math.max(1, dotRadius - 1.5)} />
                              </clipPath>
                            </defs>
                            <image
                              key={seat.foto_url}
                              href={seat.foto_url}
                              x={-dotRadius}
                              y={-dotRadius}
                              width={dotRadius * 2}
                              height={dotRadius * 2}
                              preserveAspectRatio="xMidYMin slice"
                              clipPath={`url(#${photoClip})`}
                              pointerEvents="none"
                              aria-hidden="true"
                              onError={(event) => {
                                event.currentTarget.style.display = 'none';
                              }}
                            />
                          </>
                        )}
                      </g>
                    );
                  })}

                  <text x="300" y="256" textAnchor="middle" className="vj-hemi-count">
                    {selectedParty ? visiblePool.length : points.length}
                  </text>
                  <text x="300" y="278" textAnchor="middle" className="vj-hemi-label">
                    {selectedParty ? `vagas do ${selectedParty}` : 'cadeiras eleitas'}
                  </text>
                </svg>
              </div>

              {activeSeat && (
                <div
                  className="vj-seat-spotlight"
                  style={partyStyle(activeSeat.partido)}
                  aria-live="polite"
                >
                  <div className="vj-spot-photo">
                    <Portrait
                      name={activeSeat.nome}
                      url={activeSeat.foto_url}
                      photoYear={activeSeat.foto_ano}
                    />
                  </div>

                  <div className="vj-spot-info">
                    <div className="vj-spot-tags">
                      <span className="vj-party-pill">
                        {activeSeat.partido} · {activeSeat.uf}
                      </span>
                      <span className="vj-how-tag">{seatHowLabel(activeSeat.resultado)}</span>
                    </div>
                    <h4>{activeSeat.nome}</h4>
                    <p>
                      <b>{compactNumber(activeSeat.votos)}</b> votos individuais
                      {isMunicipal ? ` · ${placeLabel}` : ''}
                    </p>
                  </div>

                  <div className="vj-spot-actions">
                    <div className="vj-spot-stepper">
                      <button
                        type="button"
                        onClick={() => stepSeat(-1)}
                        aria-label="Cadeira anterior"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => stepSeat(1)}
                        aria-label="Próxima cadeira"
                      >
                        →
                      </button>
                    </div>
                    {!native && (
                      <a className="vj-profile-link" href={personHref(activeSeat, effectiveYear)}>
                        Ver perfil →
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────────────── COMPONENTE PRINCIPAL ───────────────────── */

export default function LegendaRelato({ onGo, embedded = false }) {
  const [revision, setRevision] = useState(0);
  const retry = () => setRevision((r) => r + 1);

  const [cartelaCargo, setCartelaCargo] = useState('DEPUTADO FEDERAL');
  const [wbCargo, setWbCargo] = useState('DEPUTADO FEDERAL');
  const [wbAno, setWbAno] = useState(2022);
  const [wbUf, setWbUf] = useState('');
  const [wbTown, setWbTown] = useState('');

  const partidosRef = useRef(null);
  const explorarRef = useRef(null);

  const panorama = useRead('/legenda-investigacao/panorama', {}, true, revision);
  const growthFed = useRead(
    '/legenda-investigacao/crescimento',
    { cargo: 'DEPUTADO FEDERAL' },
    true,
    revision,
  );
  const growthEst = useRead(
    '/legenda-investigacao/crescimento',
    { cargo: 'DEPUTADO ESTADUAL' },
    true,
    revision,
  );
  const growthVer = useRead(
    '/legenda-investigacao/crescimento',
    { cargo: 'VEREADOR' },
    true,
    revision,
  );

  const growthMap = {
    'DEPUTADO FEDERAL': growthFed,
    'DEPUTADO ESTADUAL': growthEst,
    VEREADOR: growthVer,
  };
  const growthReady = OFFICES.every((c) => growthMap[c].data);
  const growthQuery = {
    loading: OFFICES.some((c) => growthMap[c].loading),
    error: OFFICES.some((c) => growthMap[c].error),
  };

  const rowsByCargo = useMemo(
    () => ({
      'DEPUTADO FEDERAL': growthFed.data?.rows || [],
      'DEPUTADO ESTADUAL': growthEst.data?.rows || [],
      VEREADOR: growthVer.data?.rows || [],
    }),
    [growthFed.data, growthEst.data, growthVer.data],
  );

  const stories = useMemo(
    () => OFFICES.map((c) => officeStory(panorama.data?.rows || [], c)),
    [panorama.data],
  );
  const stickers = useMemo(
    () => (growthReady ? stateStickers(rowsByCargo, OFFICES, UFS) : []),
    [growthReady, rowsByCargo],
  );
  const focusStory = useMemo(
    () => (growthMap[cartelaCargo].data ? partyStory(rowsByCargo[cartelaCargo]) : null),
    [growthMap[cartelaCargo].data, rowsByCargo, cartelaCargo],
  );

  const scrollTo = (ref) =>
    ref.current?.scrollIntoView({
      block: 'start',
      behavior: reduceMotion() ? 'auto' : 'smooth',
    });

  return (
    <div className="vj-page">
      {!embedded && onGo && (
        <button type="button" className="catalog-back" onClick={() => onGo('perguntas')}>
          ← As dez perguntas
        </button>
      )}

      <header className="vj-header">
        <div>
          <span className="vj-kicker">CE · MA · MS · RJ · RN · RS</span>
          <h2>
            O voto só no partido <em>ficou mais raro.</em>
          </h2>
        </div>

        <nav className="vj-nav" aria-label="Seções">
          <a href="#vj-estados">Estados</a>
          <a href="#vj-partidos">Partidos</a>
          <a href="#vj-explorar">Plenário</a>
        </nav>
      </header>

      <Status query={panorama} retry={retry} />

      {panorama.data && (
        <PanoramaSection
          stories={stories}
          onPickCargo={(c) => {
            setCartelaCargo(c);
            scrollTo(partidosRef);
          }}
        />
      )}

      <Status query={growthQuery} retry={retry} />

      {growthReady && (
        <StateStickerWall
          stickers={stickers}
          rowsByCargo={rowsByCargo}
          onExploreSlice={(nextCargo, nextUf, nextYear) => {
            setWbCargo(nextCargo);
            setWbAno(nextYear || (nextCargo === 'VEREADOR' ? 2024 : 2022));
            setWbUf(nextUf);
            setWbTown(
              nextCargo === 'VEREADOR'
                ? CAPITALS.find((c) => c.uf === nextUf)?.id || '2304400'
                : '',
            );
            scrollTo(explorarRef);
          }}
        />
      )}

      <div ref={partidosRef}>
        {focusStory && (
          <PartyStickerSection story={focusStory} cargo={cartelaCargo} setCargo={setCartelaCargo} />
        )}
      </div>

      <PlenaryExplorer
        cargo={wbCargo}
        setCargo={setWbCargo}
        ano={wbAno}
        setAno={setWbAno}
        uf={wbUf}
        setUf={setWbUf}
        town={wbTown}
        setTown={setWbTown}
        revision={revision}
        retry={retry}
        innerRef={explorarRef}
      />

      <footer className="vj-footer">
        <details>
          <summary>Como calculamos estes números</summary>
          <p>
            Dividimos o total de votos de legenda pelo total de votos válidos do cargo (legenda +
            nominais) no 1º turno de eleições regulares em CE, MA, MS, RJ, RN e RS. Dados ausentes
            não entram como zero.
          </p>
        </details>
      </footer>
    </div>
  );
}
