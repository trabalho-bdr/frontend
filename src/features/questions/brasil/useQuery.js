import { useEffect, useState } from 'react';

// Carrega `load(key)` com cancelamento; troca de chave descarta respostas antigas.
export default function useQuery(load, key) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const save = (value) => {
      if (!controller.signal.aborted) setResult({ key, attempt, ...value });
    };
    load(key, { signal: controller.signal })
      .then((data) => save({ data }))
      .catch(() => save({ error: true }));
    return () => controller.abort();
  }, [key, attempt, load]);
  const current = result?.key === key && result.attempt === attempt ? result : {};
  return {
    ...current,
    loading: Boolean(key) && !current.data && !current.error,
    retry: () => setAttempt((n) => n + 1),
  };
}
