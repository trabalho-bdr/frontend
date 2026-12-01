import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { loadTowns } from '../brasil/api.js';
import { rankingQuery, wealthQuery } from './wealthScope.js';

export const PAGE_SIZE = 30;

// Ranking de candidatos do recorte, uma página de 30 por vez (status loading | ready |
// error, com retry). Mudou o recorte, a busca, a ordem ou o filtro "só eleitos":
// volta à primeira página. Ao trocar de página, a anterior fica na tela até a nova chegar.
export default function useWealthRanking(scope, filters, enabled = true) {
  const [attempt, retry] = useState(0);
  const [page, setPage] = useState({ key: '', offset: 0 });
  const [result, setResult] = useState({ key: '', offset: 0, items: [] });
  const resetKey = [
    wealthQuery({ ...scope, excluirZero: false }),
    filters.busca,
    filters.soEleitos ? 1 : 0,
    filters.ordem,
    attempt,
  ].join('|');
  const offset = page.key === resetKey ? page.offset : 0;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const query = rankingQuery(scope, filters, offset, PAGE_SIZE);
    // A busca por nome espera o usuário parar de digitar.
    const timer = setTimeout(
      async () => {
        try {
          const data = await request('/brasil/patrimonio/ranking?' + query, {
            signal: controller.signal,
            timeout: 90000,
          });
          if (controller.signal.aborted) return;
          setResult({
            key: resetKey,
            offset,
            status: 'ready',
            resumo: data.resumo,
            filtrados: data.filtrados,
            metodo: data.metodo,
            items: data.candidatos,
          });
        } catch {
          if (!controller.signal.aborted)
            setResult({ key: resetKey, offset, status: 'error', items: [] });
        }
      },
      offset ? 0 : filters.busca ? 350 : 120,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, offset, enabled]);

  const current = result.key === resetKey ? result : { status: 'loading', items: [] };
  const pages = Math.max(1, Math.ceil((current.filtrados || 0) / PAGE_SIZE));
  return {
    ...current,
    page: Math.floor(offset / PAGE_SIZE) + 1,
    pages,
    pageLoading: current.status === 'ready' && current.offset !== offset,
    goTo: (number) =>
      setPage({ key: resetKey, offset: (Math.min(Math.max(number, 1), pages) - 1) * PAGE_SIZE }),
    retry: () => retry((n) => n + 1),
  };
}

// Municípios de uma UF (só para cargos municipais), numa leitura cacheada pelo cliente.
export function useTowns(uf, enabled) {
  const [state, setState] = useState({ key: '', rows: null, error: false });
  useEffect(() => {
    if (!enabled || !uf) return undefined;
    const controller = new AbortController();
    loadTowns(uf, { signal: controller.signal, timeout: 30000 })
      .then((rows) => !controller.signal.aborted && setState({ key: uf, rows, error: false }))
      .catch(() => !controller.signal.aborted && setState({ key: uf, rows: null, error: true }));
    return () => controller.abort();
  }, [uf, enabled]);
  return enabled && uf && state.key === uf ? state : { key: uf, rows: null, error: false };
}
