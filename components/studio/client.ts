"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Studio API çağrısı. Sunucunun yazdığı hata metnini Error olarak fırlatır. */
export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      cache: "no-store",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || "İşlem tamamlanamadı.");
  return json as T;
}

export const errorText = (error: unknown) => (error instanceof Error ? error.message : "İşlem tamamlanamadı.");

export type Loaded<T> = { data: T | null; error: string; reload: () => Promise<void> };

/** Veri gelene kadar `data` null kalır; ekranlar bu sırada sayı göstermez. */
export function useApi<T>(url: string | null): Loaded<T> {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string }>({ url, data: null, error: "" });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!url) return;
    const ticket = ++latest.current;
    try {
      const data = await api<T>(url);
      if (ticket === latest.current) setState({ url, data, error: "" });
    } catch (error) {
      if (ticket === latest.current) setState((old) => ({ url, data: old.url === url ? old.data : null, error: errorText(error) }));
    }
  }, [url]);

  useEffect(() => {
    void reload();
    return () => {
      latest.current++;
    };
  }, [reload]);

  return state.url === url ? { data: state.data, error: state.error, reload } : { data: null, error: "", reload };
}
