import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../data/client.js';
import { states } from '../data/catalog.js';
import { legendaNames as names, hasNumber } from '../data/legenda.js';
import {
  classifyPartyArchetypes,
  compactNumber,
  officeStory,
  oneIn,
  partyStory,
  stateDriverSummary,
  stateStickers,
  sumRate,
  yearsOf,
} from '../data/legendaRelato.js';
import { partyStyle } from '../catalog/partyColors.js';
import Portrait from '../catalog/Portrait.jsx';
import './legenda-relato.css';

const OFFICES = ['DEPUTADO FEDERAL', 'DEPUTADO ESTADUAL', 'VEREADOR'];
const UFS = states.map((s) => s.uf);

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

function PanoramaSection({ stories, onPickCargo }) {
  return (
    <section className="vj-panorama" aria-label="Resumo nos três cargos">
      <div className="vj-pano-grid">
        {stories.map((s) => {
          const ratioAfter = s.after && oneIn(s.after.rate);
          const fell = s.delta !== null && s.delta < 0;
          return (
            <article className="vj-pano-card" key={s.cargo}>
              <div className="vj-pano-card-top">
                <strong className="vj-office-pill">{names[s.cargo]}</strong>
                {s.delta !== null && (
                  <span className={'vj-trend-pill ' + (fell ? 'is-down' : 'is-up')}>
                    {fell ? '↓ Caiu' : '↑ Subiu'}
                  </span>
                )}
              </div>

              {s.before && s.after ? (
                <>
                  <div className="vj-pano-rates">
                    <div className="vj-rate-col is-old">
                      <small>{s.before.ano}</small>
                      <strong>{pct(s.before.rate, 1)}</strong>
                    </div>
                    <span className="vj-rate-arrow" aria-hidden="true">
                      →
                    </span>
                    <div className="vj-rate-col is-new">
                      <small>{s.after.ano}</small>
                      <strong>{pct(s.after.rate, 1)}</strong>
                    </div>
                  </div>

                  {ratioAfter && (
                    <p className="vj-human-ratio">
                      Hoje é <b>{ratioAfter.text}</b> votos
                    </p>
                  )}

                  <div className="vj-waffle-box">
                    <WaffleHundred rate={s.after.rate} label={names[s.cargo]} />
                    <small>De cada 100 votos, os amarelos foram só no partido</small>
                  </div>

                  <button
                    type="button"
                    className="vj-card-link"
                    onClick={() => onPickCargo(s.cargo)}
                  >
                    Ver partidos →
                  </button>
                </>
              ) : (
                <p className="vj-empty">Sem comparação disponível.</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/* ───────────────────── 2. MURAL DE ADESIVOS DOS 6 ESTADOS (2 COLUNAS) ───────────────────── */

function StateStickerWall({ stickers, rowsByCargo, onExploreSlice }) {
  const valid = stickers.filter((s) => s.delta !== null);
  const fellCount = valid.filter((s) => s.delta < 0).length;
  const exception = valid.find((s) => s.delta > 0) || valid[0];

  const [inspected, setInspected] = useState(null);
  const active =
    inspected ||
    (exception
      ? { cargo: exception.cargo, uf: exception.uf }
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
              ? `Caiu em ${fellCount} de ${valid.length} disputas — só subiu no RN`
              : 'Nos seis estados'}
          </h3>
        </div>
        <small className="vj-hint">Clique em um adesivo para ver os detalhes</small>
      </header>

      <div className="vj-two-col-wide">
        <div className="vj-wall-board">
          <div className="vj-wall-head" aria-hidden="true">
            <span />
            {UFS.map((u) => (
              <b key={u}>{u}</b>
            ))}
          </div>
          {OFFICES.map((cargo) => {
            const row = stickers.filter((s) => s.cargo === cargo);
            return (
              <div className="vj-wall-row" key={cargo} role="group" aria-label={names[cargo]}>
                <div className="vj-wall-cargo">
                  <strong>{names[cargo]}</strong>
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
            <span className="vj-kicker">{stateName(active.uf)}</span>
            <h4>{names[active.cargo]}</h4>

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
              onClick={() => onExploreSlice(active.cargo, active.uf)}
            >
              Ver eleitos em {active.uf} ↓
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

function PartyStickerSection({ story, cargo, setCargo }) {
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
        <OfficeTabs value={cargo} onChange={setCargo} label="Cargo dos partidos" />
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

/* ───────────────────── 4. EXPLORAR ESTADO, CIDADE E QUEM FOI ELEITO (2 COLUNAS) ───────────────────── */

function ExploreAndElected({
  cargo,
  setCargo,
  uf,
  setUf,
  town,
  setTown,
  revision,
  retry,
  innerRef,
}) {
  const [partyId, setPartyId] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setPartyId('');
    setShowAll(false);
  }, [cargo, uf, town]);

  const series = useRead(
    '/legenda-investigacao/serie-local',
    { cargo, uf, municipio: uf ? town : '' },
    true,
    revision,
  );
  const towns = useRead('/municipios', { uf, limit: 1500 }, !!uf, revision);

  const rows = series.data?.rows || [];
  const years = yearsOf(rows).slice(-2);
  const [y1, y2] = years.length > 1 ? years : [null, years[0]];

  const needsTown = cargo === 'VEREADOR';
  const canSeat = !!uf && (!needsTown || !!town);

  const resumo = useRead(
    '/legenda-investigacao/resumo',
    { ano: y2 || '', cargo, uf, municipio: needsTown ? town : '' },
    canSeat && !!y2,
    revision,
  );

  const seatsByParty = useMemo(() => {
    const map = new Map();
    for (const p of resumo.data?.partidos || []) {
      map.set(String(p.id_partido), p.cadeiras);
    }
    return map;
  }, [resumo.data]);

  const partyList = useMemo(() => {
    if (!y2) return [];
    const byId = new Map();
    for (const r of rows) {
      const k = String(r.id_partido ?? r.partido);
      const item = byId.get(k) || {
        key: k,
        id_partido: r.id_partido,
        partido: r.partido,
        before: null,
        after: null,
        legenda: 0,
      };
      if (Number(r.ano) === y1) item.before = sumRate([r])?.rate ?? null;
      if (Number(r.ano) === y2) {
        const s = sumRate([r]);
        item.after = s?.rate ?? null;
        item.legenda = s?.legenda ?? 0;
      }
      byId.set(k, item);
    }
    return [...byId.values()].filter((p) => p.after !== null).sort((a, b) => b.legenda - a.legenda);
  }, [rows, y1, y2]);

  const activeParty = partyList.find((p) => p.key === partyId) || partyList[0] || null;
  const shown = showAll ? partyList : partyList.slice(0, 8);
  const maxRate = Math.max(10, ...partyList.map((p) => p.after || 0));

  const disputa = useRead(
    '/legenda-investigacao/disputa',
    { cargo, uf, municipio: needsTown ? town : '', ano: y2 || '' },
    canSeat && !!y2,
    revision,
  );

  const disputeParty = disputa.data?.partidos?.find(
    (p) => String(p.id_partido) === String(activeParty?.id_partido),
  );
  const electedPeople = [...(disputeParty?.eleitos || [])].sort(
    (a, b) => Number(b.votos) - Number(a.votos),
  );
  const topPair = disputa.data?.comparacoes?.[0] || null;

  const placeLabel = town
    ? (towns.data || []).find((t) => String(t.id) === String(town))?.nome || 'Cidade'
    : uf
      ? stateName(uf)
      : 'Nos 6 estados';

  return (
    <section className="vj-block" id="vj-explorar" ref={innerRef}>
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">CONSULTE SEU RECORTE</span>
          <h3>Partidos, vagas e quem foi eleito</h3>
        </div>
      </header>

      <div className="vj-explorer-box">
        <div className="vj-filter-row">
          <OfficeTabs value={cargo} onChange={setCargo} label="Cargo" />

          <div className="vj-uf-pills" role="radiogroup" aria-label="Estado">
            {states.map((s) => (
              <button
                type="button"
                role="radio"
                key={s.uf}
                aria-checked={uf === s.uf}
                onClick={() => {
                  setUf(s.uf);
                  setTown('');
                }}
              >
                {s.uf}
              </button>
            ))}
          </div>

          <select
            className="vj-city-select"
            value={town}
            disabled={!uf || towns.loading || towns.error}
            onChange={(e) => setTown(e.target.value)}
            aria-label="Cidade"
          >
            <option value="">
              {!uf
                ? 'Escolha um estado'
                : towns.loading
                  ? 'Carregando cidades…'
                  : needsTown
                    ? 'Escolha uma cidade para ver eleitos'
                    : `Todo o estado (${uf})`}
            </option>
            {(towns.data || []).map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.nome}
              </option>
            ))}
          </select>
        </div>

        <Status query={series} retry={retry} />

        {series.data && partyList.length > 0 && (
          <div className="vj-two-col">
            {/* Coluna Esquerda: Lista limpa de partidos */}
            <div>
              <p className="vj-box-title">
                {names[cargo]} · {placeLabel} ({y2}) — clique em um partido
              </p>

              <ul className="vj-clean-parties">
                {shown.map((p) => {
                  const isSelected = activeParty?.key === p.key;
                  const seats = canSeat ? seatsByParty.get(String(p.id_partido)) : null;
                  return (
                    <li key={p.key} style={partyStyle(p.partido)}>
                      <button
                        type="button"
                        className={isSelected ? 'is-selected' : ''}
                        aria-pressed={isSelected}
                        onClick={() => setPartyId(p.key)}
                      >
                        <span className="vj-party-pill">{p.partido}</span>
                        <span className="vj-cp-bar">
                          <i style={{ width: `${(100 * p.after) / maxRate}%` }} />
                        </span>
                        <span className="vj-cp-nums">
                          <strong>{pct(p.after)} na sigla</strong>
                          <small>
                            {seats != null
                              ? `${seats} ${seats === 1 ? 'eleito' : 'eleitos'}`
                              : p.before !== null
                                ? `era ${pct(p.before)}`
                                : compactNumber(p.legenda) + ' votos'}
                          </small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {partyList.length > 8 && (
                <button type="button" className="vj-text-btn" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Mostrar menos' : `Ver todos os ${partyList.length} partidos`}
                </button>
              )}
            </div>

            {/* Coluna Direita: Adesivos dos Eleitos + Caso Real */}
            <div className="vj-elected-side" aria-live="polite">
              {!canSeat ? (
                <div className="vj-choose-city">
                  <strong>Escolha uma cidade acima</strong>
                  <p>Os vereadores são eleitos por município.</p>
                </div>
              ) : (
                <>
                  <p className="vj-box-title">
                    Eleitos pelo {activeParty?.partido} ({y2})
                  </p>

                  <Status query={disputa} retry={retry} />

                  {disputa.data &&
                    (electedPeople.length > 0 ? (
                      <div className="vj-elected-grid">
                        {electedPeople.slice(0, 6).map((p, i) => (
                          <a
                            key={p.id}
                            className="vj-elected-sticker"
                            style={{
                              ...partyStyle(activeParty.partido),
                              '--tilt': ((i * 37) % 5) - 2 + 'deg',
                            }}
                            href={personHref(p, y2)}
                          >
                            <div className="vj-es-photo">
                              <Portrait name={p.nome} url={p.foto_url} photoYear={p.foto_ano} />
                            </div>
                            <strong>{p.nome}</strong>
                            <small>{compactNumber(p.votos)} votos</small>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="vj-empty-box">
                        Nenhuma pessoa eleita pelo {activeParty?.partido} aqui em {y2}.
                      </p>
                    ))}

                  {topPair && (
                    <div className="vj-curiosity-card">
                      <span className="vj-kicker">POR QUE A SOMA DO PARTIDO IMPORTA?</span>
                      <p>
                        Nesta disputa, <b>{topPair.nao_eleito.nome}</b> (
                        {topPair.nao_eleito.partido}, {compactNumber(topPair.nao_eleito.votos)}{' '}
                        votos) ficou sem vaga, enquanto <b>{topPair.eleito.nome}</b> (
                        {topPair.eleito.partido}, {compactNumber(topPair.eleito.votos)} votos)
                        entrou porque seu partido somou mais votos no total.
                      </p>
                    </div>
                  )}
                </>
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
  const [wbUf, setWbUf] = useState('CE');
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
          <a href="#vj-explorar">Eleitos</a>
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
          onExploreSlice={(nextCargo, nextUf) => {
            setWbCargo(nextCargo);
            setWbUf(nextUf);
            setWbTown('');
            scrollTo(explorarRef);
          }}
        />
      )}

      <div ref={partidosRef}>
        {focusStory && (
          <PartyStickerSection story={focusStory} cargo={cartelaCargo} setCargo={setCartelaCargo} />
        )}
      </div>

      <ExploreAndElected
        cargo={wbCargo}
        setCargo={setWbCargo}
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
