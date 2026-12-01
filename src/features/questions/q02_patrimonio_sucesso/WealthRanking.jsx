import { useState } from 'react';
import { fmt } from './wealthInsights.js';
import { CARGO_LABEL } from './wealthScope.js';
import useWealthRanking, { PAGE_SIZE } from './useWealthRanking.js';

const money = (value) => 'R$ ' + Math.round(value).toLocaleString('pt-BR');
const ORDERS = [
  ['patrimonio_desc', 'Maior patrimônio'],
  ['patrimonio_asc', 'Menor patrimônio'],
  ['votos', 'Mais votados'],
];

// Barra em escala logarítmica: patrimônios variam de centenas a milhões, e em escala
// linear quase todos ficariam sem barra visível.
const barWidth = (value, max) =>
  value > 0 && max > 0 ? Math.max(3, (100 * Math.log10(1 + value)) / Math.log10(1 + max)) : 3;

function Case({ title, item, total }) {
  if (!item) return null;
  return (
    <li>
      <small>{title}</small>
      <strong>{item.nome}</strong>
      <span>
        {money(item.patrimonio)} · {item.posicao}º de {fmt(total, 0)} em patrimônio
      </span>
    </li>
  );
}

function Summary({ resumo }) {
  const n = resumo.vagas_com_patrimonio;
  const total = resumo.conhecidos;
  if (!n)
    return (
      <p className="vj-status" role="status">
        Nenhum eleito com patrimônio declarado neste recorte da base, então não há como comparar
        quem ganhou com quem é mais rico. A lista abaixo mostra todos os candidatos mesmo assim.
      </p>
    );
  const percent = Math.round(resumo.percentil_mediano_eleito * 100);
  return (
    <div className="vj-pano-grid wj-rank-cards">
      <article className="vj-pano-card">
        <div className="vj-pano-card-top">
          <strong className="vj-office-pill">Entre os mais ricos</strong>
          {resumo.vezes_o_acaso != null && (
            <span
              className={'vj-trend-pill ' + (resumo.vezes_o_acaso >= 1 ? 'is-up' : 'is-down')}
            >
              {fmt(resumo.vezes_o_acaso)}× o acaso
            </span>
          )}
        </div>
        <div className="vj-pano-rates">
          <div className="vj-rate-col is-new">
            <small>dos {fmt(n, 0)} eleitos</small>
            <strong>{fmt(resumo.acertos_topo, 0)}</strong>
          </div>
        </div>
        <p className="vj-human-ratio">
          estavam entre os <b>{fmt(n, 0)} mais ricos</b> (o mesmo número das vagas). Ao acaso,
          seriam cerca de <b>{fmt(resumo.acertos_esperados)}</b>.
        </p>
      </article>
      <article className="vj-pano-card">
        <div className="vj-pano-card-top">
          <strong className="vj-office-pill">O eleito típico</strong>
        </div>
        <div className="vj-pano-rates">
          <div className="vj-rate-col is-new">
            <small>está entre os</small>
            <strong>{percent}% mais ricos</strong>
          </div>
        </div>
        <p className="vj-human-ratio">
          Patrimônio mediano: <b>{money(resumo.mediana_eleitos)}</b> entre os eleitos contra{' '}
          <b>{resumo.mediana_nao_eleitos != null ? money(resumo.mediana_nao_eleitos) : '—'}</b>{' '}
          entre os demais.
        </p>
      </article>
      <article className="vj-pano-card">
        <div className="vj-pano-card-top">
          <strong className="vj-office-pill">Os extremos</strong>
        </div>
        <ul className="wj-cases">
          <Case title="Eleito mais pobre" item={resumo.eleito_mais_pobre} total={total} />
          <Case title="Mais rico que não se elegeu" item={resumo.rico_nao_eleito} total={total} />
        </ul>
      </article>
    </div>
  );
}

function Row({ item, max }) {
  const known = item.patrimonio != null;
  const sub = [item.nome && item.nome !== item.nome_urna ? item.nome : null, item.municipio, item.uf]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className={'wj-rank-row' + (item.eleito ? ' is-won' : '')}>
      <span className="wj-rank-pos" aria-label="Posição em patrimônio">
        {item.posicao ? item.posicao + 'º' : '—'}
      </span>
      <div className="wj-rank-who">
        <strong>{item.nome_urna || item.nome}</strong>
        <span>
          {item.partido && <span className="vj-party-pill">{item.partido}</span>}
          {sub}
        </span>
      </div>
      <div className="wj-rank-wealth">
        {known ? (
          <>
            <b>{money(item.patrimonio)}</b>
            <span className="wj-rank-bar" aria-hidden="true">
              <i style={{ width: barWidth(item.patrimonio, max) + '%' }} />
            </span>
          </>
        ) : (
          <em>Patrimônio não declarado</em>
        )}
      </div>
      <div className="wj-rank-result">
        <span
          className={
            'wj-chip ' +
            (item.eleito ? 'is-won' : item.status.startsWith('Suplente') ? 'is-alt' : 'is-lost')
          }
        >
          {item.eleito ? '✓ ' : ''}
          {item.status}
        </span>
        {item.votos != null && <small>{fmt(item.votos, 0)} votos</small>}
      </div>
    </li>
  );
}

export default function WealthRanking({ scope, enabled }) {
  const [filters, setFilters] = useState({ busca: '', soEleitos: false, ordem: 'patrimonio_desc' });
  const ranking = useWealthRanking(scope, filters, enabled);
  const { status, resumo, items, filtrados } = ranking;
  const offset = (ranking.page - 1) * PAGE_SIZE;
  const place = [CARGO_LABEL[scope.cargo], scope.ano, scope.uf || 'Brasil'].join(' · ');
  const set = (patch) => setFilters((current) => ({ ...current, ...patch }));
  const goTo = (number) => {
    ranking.goTo(number);
    document.getElementById('wj-ranking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section className="vj-block" id="wj-ranking">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">RANKING DE CANDIDATOS</span>
          <h3>Quem tem mais patrimônio é quem ganha?</h3>
        </div>
        <small className="vj-hint">
          {place}
          {resumo ? ` · ${fmt(resumo.total, 0)} candidaturas` : ''}
        </small>
      </header>

      {status === 'loading' && (
        <p className="vj-status" role="status">
          <span className="vj-pulse" aria-hidden="true" /> Montando o ranking…
        </p>
      )}
      {status === 'error' && (
        <p className="vj-status is-error" role="alert">
          Não foi possível carregar o ranking.
          <button type="button" onClick={ranking.retry}>
            Tentar novamente
          </button>
        </p>
      )}

      {status === 'ready' && !resumo && (
        <p className="vj-status" role="status">
          Nenhuma candidatura com resultado definido neste recorte.
        </p>
      )}

      {status === 'ready' && resumo && (
        <>
          <Summary resumo={resumo} />
          <div className="vj-explorer-box wj-rank-box">
            <div className="wj-rank-tools">
              <label className="wj-search">
                <span className="wj-filter-label">Buscar candidato</span>
                <input
                  type="search"
                  value={filters.busca}
                  placeholder="Nome na urna ou nome civil"
                  maxLength={60}
                  onChange={(event) => set({ busca: event.target.value })}
                />
              </label>
              <div className="vj-tabs" role="tablist" aria-label="Ordenar por">
                {ORDERS.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={filters.ordem === value}
                    onClick={() => set({ ordem: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="wj-toggle"
                aria-pressed={filters.soEleitos}
                onClick={() => set({ soEleitos: !filters.soEleitos })}
              >
                Só eleitos
              </button>
            </div>
            <p className="vj-hint wj-rank-count" aria-live="polite">
              Mostrando {fmt(offset + 1 > filtrados ? 0 : offset + 1, 0)}–
              {fmt(offset + items.length, 0)} de {fmt(filtrados, 0)}
              {filters.busca || filters.soEleitos ? ' (filtrados)' : ''} · posição 1º = maior
              patrimônio declarado
              {resumo.sem_patrimonio
                ? ` · ${fmt(resumo.sem_patrimonio, 0)} sem patrimônio declarado ficam no fim, sem posição`
                : ''}
              {resumo.sem_resultado
                ? ` · ${fmt(resumo.sem_resultado, 0)} sem resultado definido não entram`
                : ''}
            </p>
            {items.length === 0 ? (
              <p className="vj-empty">Nenhum candidato encontrado com esses filtros.</p>
            ) : (
              <ol className={'wj-rank-list' + (ranking.pageLoading ? ' is-loading' : '')}>
                {items.map((item, index) => (
                  <Row key={item.id + '-' + index} item={item} max={resumo.patrimonio_maximo} />
                ))}
              </ol>
            )}
            {ranking.pages > 1 && (
              <nav className="wj-pager" aria-label="Páginas do ranking">
                <button
                  type="button"
                  onClick={() => goTo(ranking.page - 1)}
                  disabled={ranking.page <= 1 || ranking.pageLoading}
                >
                  ← Anteriores
                </button>
                <span aria-live="polite">
                  Página {fmt(ranking.page, 0)} de {fmt(ranking.pages, 0)}
                </span>
                <button
                  type="button"
                  onClick={() => goTo(ranking.page + 1)}
                  disabled={ranking.page >= ranking.pages || ranking.pageLoading}
                >
                  Próximos →
                </button>
              </nav>
            )}
          </div>
        </>
      )}
    </section>
  );
}
