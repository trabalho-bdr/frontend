import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { wealthInsights } from './wealthInsights.js';

export function wealthQuery(scope) {
  return new URLSearchParams({
    ano: scope.ano,
    cargo: scope.cargo,
    uf: scope.uf || '',
    partido: '',
    municipio: '',
    excluir_zero: scope.excluirZero ? '1' : '0',
  }).toString();
}

// Hook com status explícito (loading | empty | error | ready) e retry, no modelo
// de useMoneyDistribution (Q9). Devolve também `data` (resposta bruta) e `insights`.
export default function useWealthRates(scope) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState(null);
  const query = wealthQuery(scope);
  const key = query + ':' + attempt;

  useEffect(() => {
    const controller = new AbortController();
    const publish = (value) => {
      if (!controller.signal.aborted) setResult({ key, ...value });
    };
    const timer = setTimeout(async () => {
      try {
        const data = await request('/pesquisa/2?' + query, {
          signal: controller.signal,
          timeout: 90000,
        });
        const insights = wealthInsights(data);
        publish(insights ? { status: 'ready', data, insights } : { status: 'empty', data });
      } catch {
        publish({ status: 'error' });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, query]);

  return {
    ...(result?.key === key ? result : { status: 'loading' }),
    retry: () => retry((n) => n + 1),
  };
}
