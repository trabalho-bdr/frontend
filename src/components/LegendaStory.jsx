import { useEffect, useRef, useState } from 'react';
import { request } from '../data/client.js';
import { states } from '../data/catalog.js';
import { legendaOffices as offices, legendaNames as names, hasNumber } from '../data/legenda.js';
import { latestYears, overviewOffices, partyChanges, voteRate } from '../data/legendaStory.js';
import Portrait from '../catalog/Portrait.jsx';
import './legenda-story.css';
import './legenda-election-labels.css';
import './legenda-round-stickers.css';

const percent = (v) =>
  hasNumber(v) ? Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%' : 'Sem dado';
const count = (v) => (hasNumber(v) ? Number(v).toLocaleString('pt-BR') : '—');
function useRead(path, params, enabled, revision) {
  const key = JSON.stringify([path, params, enabled, revision]);
  const [value, setValue] = useState({ key: null, data: null, error: false });
  useEffect(() => {
    const controller = new AbortController();
    if (!enabled) {
      setValue({ key, data: null, error: false });
      return () => controller.abort();
    }
    setValue({ key, data: null, error: false });
    request(path + '?' + new URLSearchParams(params), { signal: controller.signal, timeout: 45000 })
      .then((data) => {
        if (!controller.signal.aborted) setValue({ key, data, error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setValue({ key, data: null, error: true });
      });
    return () => controller.abort();
  }, [key]);
  return value.key === key
    ? { ...value, loading: enabled && !value.data && !value.error }
    : { data: null, error: false, loading: enabled };
}
function Status({ query, retry }) {
  return query.loading ? (
    <p className="ls-status" role="status">
      Consultando dados…
    </p>
  ) : query.error ? (
    <p className="ls-status" role="alert">
      Consulta indisponível. <button onClick={retry}>Tentar novamente</button>
    </p>
  ) : null;
}
export function VoteDots({ value, label, previous }) {
  const ref = useRef(null);
  useEffect(() => {
    if (
      !hasNumber(previous) ||
      value === null ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const animations = [];
    ref.current?.querySelectorAll('b').forEach((el, i) => {
      const before = Math.max(0, Math.min(100, (previous - i) * 100)),
        after = Math.max(0, Math.min(100, (value - i) * 100));
      if (before !== after && el.animate)
        animations.push(
          el.animate(
            [
              { clipPath: `inset(0 ${100 - before}% 0 0)` },
              { clipPath: `inset(0 ${100 - after}% 0 0)` },
            ],
            { duration: 900, easing: 'ease-in-out' },
          ),
        );
    });
    return () => animations.forEach((a) => a.cancel());
  }, [value, previous]);
  return (
    <div
      ref={ref}
      className="ls-dots"
      role="img"
      aria-label={`${label}: ${percent(value)} na legenda`}
    >
      {value === null ? (
        <span>Sem dado</span>
      ) : (
        Array.from({ length: 100 }, (_, i) => (
          <i key={i} aria-hidden="true">
            <b
              style={{
                clipPath: `inset(0 ${100 - Math.max(0, Math.min(100, (value - i) * 100))}% 0 0)`,
              }}
            />
          </i>
        ))
      )}
    </div>
  );
}
export function Overview({ rows, onCargo }) {
  const groups = overviewOffices(rows, offices);
  const complete = groups.filter(
    (g) => g.points.length === 2 && g.points.every((p) => p.valor !== null),
  );
  const fell =
    complete.length === offices.length &&
    complete.every((g) => g.points[1].valor < g.points[0].valor);
  return (
    <section className="ls-overview" aria-labelledby="ls-overview-title">
      <h3 id="ls-overview-title">
        {fell ? 'O voto de legenda perdeu espaço' : 'O peso da legenda entre eleições'}
      </h3>
      <div className="ls-overview-grid">
        {groups.map((g) => (
          <article key={g.cargo}>
            <button className="ls-office-link" onClick={() => onCargo(g.cargo)}>
              {names[g.cargo]}
            </button>
            {g.points.length ? (
              <div className="ls-before-after">
                {g.points.map((p, i) => (
                  <figure key={p.ano}>
                    <figcaption>
                      <span className="ls-election-tab">{p.ano}</span>
                      <strong>{percent(p.valor)}</strong>
                    </figcaption>
                    <VoteDots
                      value={p.valor}
                      previous={i ? g.points[0].valor : null}
                      label={`${names[g.cargo]}, ${p.ano}`}
                    />
                  </figure>
                ))}
              </div>
            ) : (
              <p className="ls-caption">Sem série disponível.</p>
            )}
          </article>
        ))}
      </div>
      <p className="ls-caption ls-center">
        Azul: legenda. Cada ponto representa 1% dos votos válidos; o último pode ser parcial.
      </p>
    </section>
  );
}
export function Growth({ rows, uf, party, onParty, onState }) {
  const changes = partyChanges(rows),
    choices = [...new Map(changes.map((r) => [String(r.id_partido), r])).values()].sort((a, b) =>
      a.partido.localeCompare(b.partido, 'pt-BR'),
    );
  const selected =
    choices.find((r) => String(r.id_partido) === party) ||
    choices.find((r) => r.partido === 'PT') ||
    choices[0];
  const points = changes.filter((r) => r.partido === selected?.partido),
    max = Math.max(0, ...points.map((r) => Math.abs(r.delta)));
  const winners = changes
      .filter((r) => r.uf === uf && r.delta > 0)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 3),
    maximum = Math.max(0, ...winners.map((r) => r.delta));
  const [first, last] = latestYears(rows),
    previous = useRef(new Map()),
    ref = useRef(null);
  useEffect(() => {
    const elements = ref.current?.querySelectorAll('[data-marker]') || [];
    const next = new Map();
    for (const element of elements) {
      const code = element.dataset.marker,
        box = element.getBoundingClientRect(),
        old = previous.current.get(code);
      next.set(code, box);
      if (
        old &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
        element.animate
      ) {
        const dx = old.left - box.left;
        if (Math.abs(dx) > 1)
          element.animate(
            [
              { transform: `translate(calc(-50% + ${dx}px), -50%)` },
              { transform: 'translate(-50%, -50%)' },
            ],
            { duration: 450, easing: 'ease-out' },
          );
      }
    }
    previous.current = next;
  }, [rows, selected?.partido]);
  if (!changes.length)
    return <p className="ls-caption">Sem duas eleições comparáveis para mostrar mudanças.</p>;
  return (
    <section className="ls-growth" aria-labelledby="vl-ranking-title" ref={ref}>
      <div className="ls-growth-heading">
        <div>
          <h3 id="vl-ranking-title">Onde a legenda ganhou espaço?</h3>
          <p>
            {first} e {last}. Comparação estadual, independente do município.
          </p>
        </div>
        <label>
          Acompanhar partido
          <select
            value={String(selected?.id_partido || '')}
            onChange={(e) => onParty(e.target.value)}
          >
            {choices.map((p) => (
              <option value={String(p.id_partido)} key={p.id_partido}>
                {p.partido}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ls-growth-grid">
        <div>
          <h4>Maiores ganhos em {uf}</h4>
          {winners.length ? (
            winners.map((p) => (
              <button
                className="ls-winner"
                key={p.id_partido}
                onClick={() => onParty(String(p.id_partido))}
                title={`${p.partido}: ${percent(p.before)} para ${percent(p.after)}`}
              >
                <span>{p.partido}</span>
                <i>
                  <b style={{ width: `${maximum ? (p.delta / maximum) * 100 : 0}%` }} />
                </i>
              </button>
            ))
          ) : (
            <p className="ls-caption">Nenhuma sigla comparável ganhou participação.</p>
          )}
        </div>
        <div>
          <h4>{selected?.partido} nos seis estados</h4>
          <div className="ls-growth-key">
            <span>Perdeu espaço</span>
            <span>Ganhou espaço</span>
          </div>
          {states.map((state) => {
            const p = points.find((r) => r.uf === state.uf),
              distance = p && max ? (p.delta / max) * 42 : 0;
            return (
              <button
                key={state.uf}
                className={'ls-state ' + (state.uf === uf ? 'is-selected' : '')}
                onClick={() => onState(state.uf)}
                aria-label={`${state.nome}: ${p ? `${percent(p.before)} para ${percent(p.after)}` : 'sem comparação'}`}
              >
                <span className="ls-state-axis">
                  <i
                    className={p?.delta < 0 ? 'is-decline' : ''}
                    style={{
                      left: `${50 + Math.min(0, distance)}%`,
                      width: `${Math.abs(distance)}%`,
                    }}
                  />
                  <b data-marker={state.uf} style={{ left: `${50 + distance}%` }}>
                    {state.uf}
                  </b>
                </span>
                <small>
                  {p
                    ? p.delta > 0
                      ? 'Ganhou espaço'
                      : p.delta < 0
                        ? 'Perdeu espaço'
                        : 'Sem mudança'
                    : 'Sem comparação'}
                </small>
                <span className="ls-tooltip">
                  {p
                    ? `${percent(p.before)} para ${percent(p.after)}`
                    : 'Sem dados nas duas eleições'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="ls-growth-foot">
        Centro: nenhuma mudança. Quanto mais distante o estado, maior a mudança. Siglas históricas
        não são unificadas.
      </p>
    </section>
  );
}
export function ElectedStickers({ people, party, year }) {
  return (
    <div className="ls-stickers">
      {people.slice(0, 3).map((p) => (
        <figure
          className="ls-sticker"
          key={p.id}
          aria-label={`${p.nome}, ${party}, ${count(p.votos)} votos individuais`}
        >
          <a
            className="ls-sticker-link"
            href={
              p.id || p.id_candidato
                ? '#' +
                  new URLSearchParams({
                    page: 'candidatos',
                    story: 'perfil',
                    q1_pessoaId: String(p.id_candidato || ''),
                    q1_candidaturaId: String(p.id || ''),
                    q1_ano: String(year),
                  })
                : undefined
            }
            aria-label={`Abrir perfil de ${p.nome}`}
          >
            <Portrait name={p.nome} url={p.foto_url} photoYear={p.foto_ano} />
            <figcaption>
              <strong>{p.nome}</strong>
              <span>
                {party} · {year}
              </span>
              {p.foto_url && p.foto_ano && Number(p.foto_ano) !== year && (
                <small>Foto de referência / {p.foto_ano}</small>
              )}
            </figcaption>
          </a>
        </figure>
      ))}
    </div>
  );
}
export default function LegendaStory({ initialScope }) {
  const [cargo, setCargo] = useState(
    offices.includes(initialScope?.cargo) ? initialScope.cargo : 'DEPUTADO FEDERAL',
  );
  const [uf, setUf] = useState(
      states.some((s) => s.uf === initialScope?.uf) ? initialScope.uf : '',
    ),
    [town, setTown] = useState('');
  const [party, setParty] = useState(''),
    [follow, setFollow] = useState(''),
    [revision, setRevision] = useState(0);
  const retry = () => setRevision((r) => r + 1),
    changeState = (value) => {
      setUf(value);
      setTown('');
      setParty('');
    };
  const overview = useRead('/legenda-investigacao/panorama', {}, true, revision);
  const history = useRead(
    '/legenda-investigacao/serie-local',
    { cargo, uf, municipio: town },
    !!uf,
    revision,
  );
  const growth = useRead('/legenda-investigacao/crescimento', { cargo }, !!uf, revision);
  const towns = useRead('/municipios', { uf, limit: 1500 }, !!uf, revision);
  const rows = history.data?.rows || [],
    [first, last] = latestYears(rows);
  const current = rows
    .filter((r) => Number(r.ano) === last)
    .sort((a, b) => Number(b.legenda) - Number(a.legenda));
  const chosen = current.find((r) => String(r.id_partido) === party) || current[0];
  const visible =
    chosen && !current.slice(0, 3).includes(chosen)
      ? [chosen, ...current.filter((r) => r !== chosen).slice(0, 2)]
      : current.slice(0, 3);
  const single = !!uf && (cargo !== 'VEREADOR' || !!town);
  const results = useRead(
    '/legenda-investigacao/disputa',
    {
      cargo,
      uf,
      municipio: cargo === 'VEREADOR' ? town : '',
      ano: last || (cargo === 'VEREADOR' ? 2024 : 2022),
    },
    single && !!chosen,
    revision,
  );
  const selected = results.data?.partidos?.find(
    (p) => String(p.id_partido) === String(chosen?.id_partido),
  );
  const people = [...(selected?.eleitos || [])].sort((a, b) => Number(b.votos) - Number(a.votos));
  const location = town
    ? (towns.data || []).find((t) => String(t.id) === town)?.nome || 'Município selecionado'
    : states.find((s) => s.uf === uf)?.nome;
  const explore = useRef(null);
  return (
    <div className="ls-page">
      <Status query={overview} retry={retry} />
      {overview.data && (
        <Overview
          rows={overview.data.rows || []}
          onCargo={(value) => {
            setCargo(value);
            setParty('');
            setFollow('');
            explore.current?.scrollIntoView({
              block: 'start',
              behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'auto'
                : 'smooth',
            });
          }}
        />
      )}
      <section className="ls-explore" ref={explore} aria-labelledby="ls-explore-title">
        <h3 id="ls-explore-title">Entre partidos, o movimento varia.</h3>
        <p className="ls-caption">Escolha um recorte para comparar.</p>
        <div className="ls-filters">
          <label>
            Cargo
            <select
              value={cargo}
              onChange={(e) => {
                setCargo(e.target.value);
                setParty('');
                setFollow('');
              }}
            >
              {offices.map((c) => (
                <option value={c} key={c}>
                  {names[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select value={uf} onChange={(e) => changeState(e.target.value)}>
              <option value="">Escolha um estado</option>
              {states.map((s) => (
                <option key={s.uf} value={s.uf}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Município
            <select
              value={town}
              disabled={!uf || towns.loading || towns.error}
              onChange={(e) => {
                setTown(e.target.value);
                setParty('');
              }}
            >
              <option value="">{towns.loading ? 'Carregando…' : 'Todos os municípios'}</option>
              {(towns.data || []).map((t) => (
                <option value={String(t.id)} key={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Status query={towns} retry={retry} />
        {!uf ? (
          <p className="ls-prompt">
            Seis estados disponíveis. Selecione um estado para ver os partidos.
          </p>
        ) : (
          <>
            <Status query={growth} retry={retry} />
            {growth.data && (
              <Growth
                rows={growth.data.rows || []}
                uf={uf}
                party={follow || String(chosen?.id_partido || '')}
                onParty={setFollow}
                onState={changeState}
              />
            )}
            <h3 className="ls-parties-title">Quanto a legenda pesa em cada partido?</h3>
            <div
              className="ls-scope-label"
              role="group"
              aria-label="Recorte da comparação de partidos"
            >
              <span>{names[cargo]}</span>
              <strong>{location}</strong>
              {first && (
                <span>
                  {first} e {last}
                </span>
              )}
            </div>
            <Status query={history} retry={retry} />
            {history.data && !current.length && (
              <p className="ls-prompt">Sem dados disponíveis neste recorte.</p>
            )}
            <div className="ls-party-grid">
              {visible.map((p) => (
                <article key={p.id_partido}>
                  <button
                    aria-pressed={p === chosen}
                    onClick={() => {
                      setParty(String(p.id_partido));
                      setFollow(String(p.id_partido));
                    }}
                  >
                    {p.partido}
                  </button>
                  {[first, last].map((year) => {
                    const rate = voteRate(
                      rows.find(
                        (r) =>
                          Number(r.ano) === year && String(r.id_partido) === String(p.id_partido),
                      ),
                    );
                    return (
                      <div className="ls-share" key={year}>
                        <div>
                          <span className="ls-election-tab">Eleição {year}</span>
                          <strong>{percent(rate)}</strong>
                        </div>
                        <i
                          role="img"
                          aria-label={`${year}: ${percent(rate)} na legenda, escala de 0 a 100%`}
                        >
                          <b style={{ width: `${rate ?? 0}%` }} />
                        </i>
                      </div>
                    );
                  })}
                </article>
              ))}
            </div>
            {!!visible.length && (
              <p className="ls-caption">
                Cada faixa vale 100% dos votos do próprio partido. Três maiores em votos de legenda;
                selecione uma sigla para ver os eleitos.
              </p>
            )}
            {chosen && (
              <section className="ls-people">
                <h3>Eleitos: {chosen.partido}</h3>
                <p className="ls-caption">
                  {last} /{' '}
                  {single
                    ? cargo === 'VEREADOR'
                      ? location
                      : `Eleição estadual: ${uf}`
                    : 'Selecione um município para ver uma única disputa.'}
                  {town && cargo !== 'VEREADOR'
                    ? ' Os votos acima são locais; as cadeiras são estaduais.'
                    : ''}
                </p>
                <Status query={results} retry={retry} />
                {results.data &&
                  (people.length ? (
                    <>
                      <ElectedStickers people={people} party={chosen.partido} year={last} />
                      <p className="ls-caption ls-center">
                        {people.length > 3 ? 'Três mais votados entre os eleitos. ' : ''}A votação
                        coletiva não permite dizer quem dependeu exclusivamente da legenda.
                      </p>
                    </>
                  ) : (
                    <p className="ls-prompt">Nenhuma pessoa eleita registrada para esta sigla.</p>
                  ))}
              </section>
            )}
          </>
        )}
      </section>
      <p className="ls-source">
        Fonte: base eleitoral do projeto, primeiro turno e eleições regulares. CE, MA, MS, RJ, RN e
        RS. Ausência não é zero; federações não são agregadas. Resultado registrado não equivale a
        mandato atual.
      </p>
    </div>
  );
}
