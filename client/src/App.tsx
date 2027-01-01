import { useEffect, useState } from 'react';

type ApiStatus = 'checking' | 'connected' | 'unavailable';

export function App() {
  const [status, setStatus] = useState<ApiStatus>('checking');

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/health', { signal: controller.signal })
      .then((response) => setStatus(response.ok ? 'connected' : 'unavailable'))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable');
      });

    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>AI Notes</h1>
      <p role="status">API: {status}</p>
    </main>
  );
}
