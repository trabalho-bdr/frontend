import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { buildOptions, schoolQuery } from './schoolScope.js';
import { schoolInsights } from './schoolInsights.js';

// Opções de filtro (ano × cargo × UF) numa única leitura.
export function useSchoolOptions() {
  const [attempt, retry] = useState(0);
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    request('/brasil/escolaridade/opcoes', { signal: controller.signal, timeout: 60000 })
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ status: 'ready', options: buildOptions(data.recortes) });
      })
      .catch(() => !controller.signal.aborted && setState({ status: 'error' }));
    return () => controller.abort();
  }, [attempt]);
  return { ...state, retry: () => retry((n) => n + 1) };
}

// Dados do recorte: status explícito (loading | empty | error | ready) e retry.
export default function useSchoolData(scope, enabled = true) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState(null);
  const query = schoolQuery(scope);
  const key = query + ':' + attempt;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const publish = (value) => {
      if (!controller.signal.aborted) setResult({ key, ...value });
    };
    const timer = setTimeout(async () => {
      try {
        const data = await request('/brasil/escolaridade?' + query, {
          signal: controller.signal,
          timeout: 90000,
        });
        const insights = schoolInsights(data);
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
