import { useEffect, useState } from 'react';
import SearchSelect from '../catalog/SearchSelect.jsx';
import { readContext } from '../data/investigationContext.js';
import {
  loadOptions,
  loadTowns,
  loadFinancing,
  partyFinancingKey,
  fundingRankingKey,
} from '../features/questions/brasil/api.js';
import useQuery from '../features/questions/brasil/useQuery.js';
import { FUNDING, pct, num, money, moneyShort } from '../features/questions/brasil/format.js';
import { Status, Block, Method } from '../features/questions/brasil/Parts.jsx';
import {
  CARGO_IDS,
  MUNICIPAL_CARGOS,
  yearsOf,
  cargosOf,
  fitYearCargo,
} from '../features/questions/brasil/scope.js';
import './question-brasil.css';

const PUBLICO = FUNDING.publico.color,
  PRIVADO = FUNDING.privado.color;
const MUNICIPAIS = MUNICIPAL_CARGOS;
const KEY = 'anos_financiamento';
// 0 = todas as eleições / todos os cargos (filtro vazio).
const DEFAULT = { ano: 0, cargo: 0, uf: '', municipio: '', tipo: 'total' };
const SEM_ORIGEM = '#b9b0a0';
const TIPOS = [
  { id: 'total', nome: 'Público e privado' },
  { id: 'publico', nome: 'Só dinheiro público' },
  { id: 'privado', nome: 'Só dinheiro privado' },
];

function initialScope() {
  const ctx = readContext();
  return {
    ...DEFAULT,
    ano: Number(ctx.ano) || 0,
    cargo: CARGO_IDS[String(ctx.cargo || '').toUpperCase()] || 0,
  };
}

export default function QuestionEightShell({ standalone = false }) {
  const [scope, setScope] = useState(initialScope);
  const options = useQuery(loadOptions, 'opcoes');
  const cargos = (options.data?.cargos || []).filter((c) => c[KEY].length);
  const anos = yearsOf(cargos, KEY);
  const cargosAno = scope.ano ? cargosOf(cargos, KEY, scope.ano) : cargos;

  // Ordem dos filtros: eleição → cargo → estado → município. Cada mudança ajusta os seguintes.
  // Ano 0 e cargo 0 são "todas as eleições" e "todos os cargos".
  const normalize = (s) => {
    if (!cargos.length) return s;
    let { ano, cargo } = s;
    if (ano && !anos.includes(ano)) ano = 0;
    if (cargo && !cargos.some((c) => c.id === cargo)) cargo = 0;
    if (ano && cargo) ({ ano, cargo } = fitYearCargo(cargos, KEY, ano, cargo));
    const uf = cargo === 1 ? '' : s.uf;
    const municipio = MUNICIPAIS.includes(cargo) && uf ? s.municipio : '';
    return { ...s, ano, cargo, uf, municipio };
  };
  const fitted = normalize(scope);
  const ready = !options.data || (fitted.ano === scope.ano && fitted.cargo === scope.cargo);
  useEffect(() => {
    if (!ready) setScope(fitted);
  }, [ready, fitted.ano, fitted.cargo]);
  const change = (patch) => setScope((s) => normalize({ ...s, ...patch }));
  const reset = () => setScope(normalize(DEFAULT));

  const municipal = MUNICIPAIS.includes(scope.cargo);
  const nacional = scope.cargo === 1;
  const towns = useQuery(loadTowns, municipal ? scope.uf : '');
  const parties = useQuery(loadFinancing, ready ? partyFinancingKey(scope) : '');
  const ranking = useQuery(loadFinancing, ready ? fundingRankingKey(scope) : '');

  const cargoName = scope.cargo
    ? cargos.find((c) => c.id === scope.cargo)?.nome || ''
    : 'Todos os cargos';
  const anoLabel = scope.ano || 'Todas as eleições';
  const ufName = options.data?.estados.find((e) => e.uf === scope.uf)?.nome;
  const townName = towns.data?.find((t) => t.id === scope.municipio)?.nome;
  const place = townName ? `${townName} (${scope.uf})` : ufName || 'Brasil';
  const mixed = !scope.ano || !scope.cargo;
  const tipoName = TIPOS.find((t) => t.id === scope.tipo)?.nome.toLowerCase();

  return (
    <div className="qb-shell">
      <header className="qb-head">
        <span>
          {standalone ? 'ARQUIVO DA DEMOCRACIA / FINANCIAMENTO' : 'ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 08'}
        </span>
        <h1>Financiamento</h1>
        <p>
          De onde veio o dinheiro das campanhas: quanto foi dinheiro público (fundos eleitoral e
          partidário) e quanto foi privado (doações e recursos próprios), quais partidos e quais
          candidatos mais receberam.
        </p>
      </header>

      <section className="qb-filters" aria-label="Filtros">
        <div className="qb-filters-head">
          <h2>Filtros</h2>
          <button type="button" className="qb-link" onClick={reset}>
            Limpar filtros
          </button>
        </div>
        <div>
          <label>
            Eleição
            <select value={scope.ano} onChange={(e) => change({ ano: Number(e.target.value) })}>
              <option value={0}>Todas as eleições</option>
              {anos.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cargo
            <select
              value={scope.cargo}
              onChange={(e) => change({ cargo: Number(e.target.value), municipio: '' })}
            >
              <option value={0}>Todos os cargos</option>
              {cargosAno.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select
              value={scope.uf}
              disabled={nacional}
              onChange={(e) => change({ uf: e.target.value, municipio: '' })}
            >
              <option value="">{nacional ? 'Brasil (eleição nacional)' : 'Todos os estados'}</option>
              {(options.data?.estados || []).map((e) => (
                <option key={e.uf} value={e.uf}>
                  {e.nome}
                </option>
              ))}
            </select>
          </label>
          {municipal && !scope.uf && (
            <label>
              Município
              <select disabled value="">
                <option value="">Escolha um estado primeiro</option>
              </select>
            </label>
          )}
          {municipal && scope.uf && (
            <div className="qb-search">
              <SearchSelect
                label="Município"
                value={scope.municipio}
                options={[
                  { value: '', label: 'Todos os municípios' },
                  ...(towns.data || []).map((t) => ({ value: t.id, label: t.nome })),
                ]}
                onChange={(municipio) => change({ municipio })}
                showResultCount
              />
            </div>
          )}
          <label>
            Tipo de dinheiro
            <select value={scope.tipo} onChange={(e) => change({ tipo: e.target.value })}>
              {TIPOS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <Status result={ranking} label="o financiamento deste recorte">
        {(data) => <Summary resumo={data.resumo} place={place} cargo={cargoName} ano={anoLabel} />}
      </Status>

      <Block
        kicker={`${cargoName} · ${place} · ${anoLabel}`}
        title="Partidos que mais receberam"
        lead={`Partidos ordenados pelo dinheiro ${tipoName === 'público e privado' ? 'total' : tipoName.replace('só ', '')} que suas candidaturas declararam. Cada barra mostra a parte pública e a parte privada.`}
      >
        <FundLegend />
        <Status result={parties} label="os partidos">
          {(data) => <PartyBars rows={data.partidos.slice(0, 12)} tipo={scope.tipo} />}
        </Status>
      </Block>

      <Block
        kicker={`${cargoName} · ${place} · ${anoLabel}`}
        title="Quem mais recebeu"
        lead=""
      >
        <FundLegend />
        <Status result={ranking} label="o ranking">
          {(data) => <PeopleRanking rows={data.pessoas} tipo={scope.tipo} mixed={mixed} />}
        </Status>
      </Block>

      <Method
        items={[
          'Dinheiro declarado pelas próprias candidaturas à Justiça Eleitoral (Receita_Candidatura). Público = Fundo Especial de Financiamento de Campanha e Fundo Partidário; privado = doações de pessoas, recursos próprios e outros.',
          'Valores nominais, sem correção pela inflação. Repasses entre candidaturas podem aparecer em mais de uma campanha.',
          '“Eleito” considera também o 2º turno. Receber mais dinheiro não garante a eleição, e o contrário também vale.',
        ]}
      />
    </div>
  );
}

function FundLegend() {
  return (
    <ul className="qb-legend">
      <li>
        <i className="qb-swatch" style={{ background: PUBLICO }} /> Dinheiro público
      </li>
      <li>
        <i className="qb-swatch" style={{ background: PRIVADO }} /> Dinheiro privado
      </li>
      <li>
        <i className="qb-swatch" style={{ background: SEM_ORIGEM }} /> Origem não informada
      </li>
    </ul>
  );
}

function Summary({ resumo, place, cargo, ano }) {
  const ni = resumo.nao_informado || 0;
  const total = (resumo.publico || 0) + (resumo.privado || 0) + ni;
  if (!resumo.candidaturas)
    return <p className="qb-state">Não há candidaturas com resultado neste recorte.</p>;
  return (
    <>
      <section className="qb-answer" aria-label="Resumo do financiamento">
        <article>
          <small>Dinheiro público</small>
          <strong>{moneyShort(resumo.publico)}</strong>
          <p>
            {pct(total ? resumo.publico / total : 0)} do dinheiro declarado · {cargo} · {place} ·{' '}
            {ano}.
          </p>
        </article>
        <article>
          <small>Dinheiro privado</small>
          <strong>{moneyShort(resumo.privado)}</strong>
          <p>{pct(total ? resumo.privado / total : 0)} do total declarado.</p>
        </article>
        <article>
          <small>Candidaturas com dinheiro declarado</small>
          <strong>{num(resumo.com_dinheiro)}</strong>
          <p>de {num(resumo.candidaturas)} candidaturas no recorte.</p>
        </article>
      </section>
      {ni > 0 && (
        <p className="qb-note">
          {moneyShort(ni)} ({pct(ni / total)}) não têm origem informada na base — é o caso de todo
          o dinheiro de 2002, quando o registro não separava público de privado.
        </p>
      )}
    </>
  );
}

const valueOf = (r, tipo) =>
  tipo === 'publico'
    ? r.publico
    : tipo === 'privado'
      ? r.privado
      : r.publico + r.privado + (r.nao_informado || 0);

function MoneyBar({ publico, privado, nao_informado: ni = 0, max, tipo }) {
  const show = (k) => tipo === 'total' || tipo === k;
  return (
    <span className="qb-fund-bar" aria-hidden="true">
      {show('publico') && publico > 0 && (
        <i style={{ width: (publico / max) * 100 + '%', background: PUBLICO }} />
      )}
      {show('privado') && privado > 0 && (
        <i style={{ width: (privado / max) * 100 + '%', background: PRIVADO }} />
      )}
      {tipo === 'total' && ni > 0 && (
        <i style={{ width: (ni / max) * 100 + '%', background: SEM_ORIGEM }} />
      )}
    </span>
  );
}

// Resumo de origem abaixo do valor: público/privado, ou "origem não informada".
function originNote(r) {
  const known = r.publico + r.privado;
  if (!known) return 'origem não informada';
  return `${moneyShort(r.publico)} público · ${moneyShort(r.privado)} privado`;
}

function PartyBars({ rows, tipo }) {
  if (!rows.length) return <p className="qb-state">Nenhum partido declarou esse tipo de dinheiro.</p>;
  const max = Math.max(...rows.map((r) => valueOf(r, tipo))) || 1;
  return (
    <ol className="qb-fund-list">
      {rows.map((r, i) => (
        <li key={r.id_partido}>
          <span className="qb-fund-pos">{i + 1}</span>
          <span className="qb-fund-name">
            <b>{r.sigla}</b>
            <small>
              {num(r.candidaturas)} candidaturas · {num(r.eleitos)} eleitos
            </small>
          </span>
          <MoneyBar {...r} max={max} tipo={tipo} />
          <span className="qb-fund-value">
            <b>{moneyShort(valueOf(r, tipo))}</b>
            {tipo === 'total' && (
              <small>
                {r.publico + r.privado
                  ? `${pct(r.publico / (r.publico + r.privado))} público`
                  : 'origem não informada'}
              </small>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

function PeopleRanking({ rows, tipo, mixed }) {
  if (!rows.length)
    return <p className="qb-state">Nenhuma candidatura declarou esse tipo de dinheiro.</p>;
  const max = Math.max(...rows.map((r) => valueOf(r, tipo))) || 1;
  return (
    <ol className="qb-fund-list">
      {rows.map((r, i) => (
        <li key={r.nome + i}>
          <span className="qb-fund-pos">{i + 1}</span>
          <span className="qb-fund-name">
            <b>
              {r.nome}
              {r.eleito && <em className="qb-badge">eleito</em>}
            </b>
            <small>
              {[
                mixed && `${r.cargo} ${r.ano}`,
                r.partido,
                r.municipio ? `${r.municipio} (${r.uf})` : r.uf === 'BR' ? 'Brasil' : r.uf,
              ]
                .filter(Boolean)
                .join(' · ')}
              {r.votos != null && ` · ${num(r.votos)} votos`}
            </small>
          </span>
          <MoneyBar {...r} max={max} tipo={tipo} />
          <span className="qb-fund-value">
            <b>{money(valueOf(r, tipo))}</b>
            {tipo === 'total' && <small>{originNote(r)}</small>}
          </span>
        </li>
      ))}
    </ol>
  );
}
