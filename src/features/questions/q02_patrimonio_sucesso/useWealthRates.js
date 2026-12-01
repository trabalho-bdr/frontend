import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { wealthInsights } from './wealthInsights.js';
import { buildOptions, wealthQuery } from './wealthScope.js';

export { wealthQuery };

// Opções de filtro (ano × cargo × UF) numa única leitura; cacheadas pelo cliente.
export function useWealthOptions() {
  const [attempt, retry] = useState(0);
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    request('/brasil/patrimonio/opcoes', { signal: controller.signal, timeout: 60000 })
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ status: 'ready', options: buildOptions(data.recortes) });
      })
      .catch(() => !controller.signal.aborted && setState({ status: 'error' }));
    return () => controller.abort();
  }, [attempt]);
  return { ...state, retry: () => retry((n) => n + 1) };
}

// Hook com status explícito (loading | empty | error | ready) e retry, no modelo
// de useMoneyDistribution (Q9). Devolve também `data` (resposta bruta) e `insights`.
export default function useWealthRates(scope, enabled = true) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState(null);
  const query = wealthQuery(scope);
  const key = query + ':' + attempt;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const publish = (value) => {
      if (!controller.signal.aborted) setResult({ key, ...value });
    };
    const timer = setTimeout(async () => {
      try {
        const data = await request('/brasil/patrimonio?' + query, {
          signal: controller.signal,
          timeout: 90000,
        });
        const insights = wealthInsights(data);
        publish(insights ? { status: 'ready', data, insights } : { status: 'empty', data });
      } catch {
        publish({ status: 'error' });
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, query, enabled]);

  return {
    ...(result?.key === key ? result : { status: 'loading' }),
    retry: () => retry((n) => n + 1),
  };
}
