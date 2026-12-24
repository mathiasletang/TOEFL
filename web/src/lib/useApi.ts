import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(!!url);
  // Only the latest request counts: a slow answer to an earlier URL must not replace a newer one.
  const latest = useRef(0);
  const load = useCallback(async () => {
    if (!url) return;
    const id = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const v = await api.get<T>(url);
      if (id === latest.current) setData(v);
    } catch (e) {
      if (id === latest.current) setError(e);
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, error, loading, reload: load, setData };
}
