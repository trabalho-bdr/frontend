import { useEffect, useState } from 'react';

export default function useElectionOptions(load, key) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const save = (value) => {
      if (!controller.signal.aborted) setResult({ key, attempt, ...value });
    };
    load(key, { signal: controller.signal })
      .then((rows) => save({ rows }))
      .catch(() => save({ error: true }));
    return () => controller.abort();
  }, [key, attempt, load]);

  return {
    ...(result?.key === key && result.attempt === attempt ? result : {}),
    retry: () => setAttempt((n) => n + 1),
  };
}
