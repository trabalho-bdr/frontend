import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';

export default function useCloudQuery(query) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const key = query + ':' + attempt;
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const save = (data) => {
      if (!controller.signal.aborted) setResult({ key, ...data });
    };
    request('/bdr/q9/expressoes?' + query, { signal: controller.signal, timeout: 90000 }).then(
      save,
      () => save({ status: 'error' }),
    );
    return () => controller.abort();
  }, [query, key]);
  return {
    ...(result?.key === key ? result : { status: 'loading' }),
    retry: () => setAttempt((n) => n + 1),
  };
}
