import { useState } from 'react';
import { fmt, rankMunicipalities, pageOf } from './schoolInsights.js';

const PORTE_NOME = {
  pequeno: 'Até 20 mil hab.',
  medio: '20 a 100 mil',
  grande: '100 a 500 mil',
  metropole: 'Mais de 500 mil',
};
const SIZE = 10;

export default function SchoolRanking({ data, ins }) {
  const [order, setOrder] = useState('menor');
  const [page, setPage] = useState(1);
  const list = data.municipios || [];
  if (list.length < 3) return null;
  const sorted = rankMunicipalities(list, order);
  const view = pageOf(sorted, page, SIZE);
  const offset = (view.page - 1) * SIZE;
  const scale = Math.max(10, ...list.map((m) => Math.max(m.x, m.y)));
  const goTo = (n) => {
    setPage(n);
    document.getElementById('sj-ranking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <section className="vj-block" id="sj-ranking">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">RANKING DE MUNICÍPIOS</span>
          <h3>Onde a diferença é menor e onde é maior</h3>
        </div>
        <div className="vj-tabs" role="tablist" aria-label="Ordem do ranking">
          <button type="button" role="tab" aria-selected={order === 'menor'} onClick={() => { setOrder('menor'); setPage(1); }}>
            Menor diferença primeiro
          </button>
          <button type="button" role="tab" aria-selected={order === 'maior'} onClick={() => { setOrder('maior'); setPage(1); }}>
            Maior diferença primeiro
          </button>
        </div>
      </header>
      <div className="vj-explorer-box">
        <p className="vj-hint sj-rank-count" aria-live="polite">
          Mostrando {fmt(offset + 1, 0)}–{fmt(offset + view.items.length, 0)} de {fmt(list.length, 0)}{' '}
          municípios com {ins.lugares.minimo} ou mais candidatos · diferença = candidatos com diploma
          menos eleitores com diploma, em pontos
        </p>
        <ol className="sj-rank-list">
          {view.items.map((m, index) => (
            <li className="sj-rank-row" key={m.id}>
              <span className="wj-rank-pos">{offset + index + 1}º</span>
              <div className="wj-rank-who">
                <strong>{m.nome}</strong>
                <span>
                  {m.uf}
                  {m.porte ? ` · ${PORTE_NOME[m.porte]}` : ''} · {fmt(m.candidatos, 0)} candidatos
                </span>
              </div>
              <div className="sj-rank-bars">
                <span className="sj-rank-line">
                  <small>Eleitores</small>
                  <span className="sj-rank-bar is-voters">
                    <i style={{ width: (100 * m.x) / scale + '%' }} />
                  </span>
                  <b>{fmt(m.x)}%</b>
                </span>
                <span className="sj-rank-line">
                  <small>Candidatos</small>
                  <span className="sj-rank-bar is-cands">
                    <i style={{ width: (100 * m.y) / scale + '%' }} />
                  </span>
                  <b>{fmt(m.y)}%</b>
                </span>
              </div>
              <span className={'wj-chip ' + (m.diferenca > 0 ? 'is-won' : 'is-alt')}>
                {m.diferenca > 0 ? '+' : ''}
                {fmt(m.diferenca)} pontos
              </span>
            </li>
          ))}
        </ol>
        {view.pages > 1 && (
          <nav className="wj-pager" aria-label="Páginas do ranking">
            <button type="button" onClick={() => goTo(view.page - 1)} disabled={view.page <= 1}>
              ← Anteriores
            </button>
            <span aria-live="polite">
              Página {fmt(view.page, 0)} de {fmt(view.pages, 0)}
            </span>
            <button type="button" onClick={() => goTo(view.page + 1)} disabled={view.page >= view.pages}>
              Próximos →
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}
