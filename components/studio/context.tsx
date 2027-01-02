"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { api, errorText, useApi, type Loaded } from "@/components/studio/client";
import { Modal } from "@/components/studio/ui";
import { todayIso } from "@/lib/studio-date";
import type { PricingModel } from "@/lib/studio-finance";
import { toFirm, type Firm } from "@/lib/studio-overview";
import type { TenantMeta } from "@/lib/studio-tenant";

type Me = { userId: string; fullName: string; email: string; role: string };
export type Pricing = PricingModel & { features: Record<string, Record<string, boolean | string>>; history: any[] };

type Question = {
  title: string;
  body?: React.ReactNode;
  confirm: string;
  danger?: boolean;
  /** Verilirse en az 5 karakterlik gerekçe istenir ve `run` ona göre çağrılır. */
  reasonLabel?: string;
  /** Dönen metin başarı bildirimi olur. Hata fırlatırsa pencere açık kalır. */
  run: (reason: string) => Promise<string | void> | string | void;
};

type Studio = {
  me: Me | null;
  isOwner: boolean;
  today: string;
  firms: Loaded<Firm[]>;
  pricing: Loaded<Pricing>;
  ask: (question: Question) => void;
  /** Güncel kaydı okur, yalnızca `change` sonucunu gönderir, listeyi yeniler. */
  saveFirm: (firmId: string, change: (firm: Firm) => FirmChange) => Promise<void>;
  setUnsaved: (key: string, dirty: boolean) => void;
  hasUnsaved: () => boolean;
};

export type FirmChange = {
  meta?: Partial<Omit<TenantMeta, "billingLedger" | "tickets">> & { billingLedger?: unknown[]; tickets?: unknown[] };
  fullName?: string;
  phone?: string;
  email?: string;
  actionType?: "QUICK_EXTEND";
  reason?: string;
};

const StudioContext = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const value = useContext(StudioContext);
  if (!value) throw new Error("useStudio yalnızca Studio sayfalarında kullanılır.");
  return value;
}

/** Bölümde kaydedilmemiş değişiklik olduğunu bildirir; sayfadan ayrılırken sorulur. */
export function useUnsaved(key: string, dirty: boolean) {
  const { setUnsaved } = useStudio();
  useEffect(() => {
    setUnsaved(key, dirty);
    return () => setUnsaved(key, false);
  }, [key, dirty, setUnsaved]);
}

const STALE_AFTER_MS = 60_000;

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const meState = useApi<{ user: Me | null }>("/api/auth/me");
  const rows = useApi<{ data: any[] }>("/api/studio/customers");
  const pricing = useApi<Pricing>("/api/studio/pricing");
  const [question, setQuestion] = useState<Question | null>(null);
  const [today, setToday] = useState(todayIso);
  const unsaved = useRef(new Set<string>());
  const loadedAt = useRef(Date.now());

  const firmList = useMemo(() => rows.data?.data.map(toFirm) ?? null, [rows.data]);
  const { reload: reloadFirms } = rows;

  // Açık bırakılan sekme eski veriyle ve eski tarihle çalışmasın.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible" || Date.now() - loadedAt.current < STALE_AFTER_MS) return;
      loadedAt.current = Date.now();
      setToday(todayIso());
      void reloadFirms();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [reloadFirms]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current.size) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useEffect(() => setQuestion(null), [pathname]);

  const setUnsaved = useCallback((key: string, dirty: boolean) => {
    if (dirty) unsaved.current.add(key);
    else unsaved.current.delete(key);
  }, []);
  const hasUnsaved = useCallback(() => unsaved.current.size > 0, []);

  const saveFirm = useCallback<Studio["saveFirm"]>(
    async (firmId, change) => {
      const fresh = await api<{ customer: any }>(`/api/studio/customers/${firmId}`);
      const { meta, ...rest } = change(toFirm(fresh.customer));
      await api(`/api/studio/customers/${firmId}`, "PUT", { saasMetadata: meta ?? {}, ...rest });
      await reloadFirms();
    },
    [reloadFirms],
  );

  const me = meState.data?.user ?? null;
  const value = useMemo<Studio>(
    () => ({
      me,
      isOwner: me?.role === "PLATFORM_OWNER",
      today,
      firms: { data: firmList, error: rows.error, reload: reloadFirms },
      pricing,
      ask: setQuestion,
      saveFirm,
      setUnsaved,
      hasUnsaved,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, today, firmList, rows.error, reloadFirms, pricing.data, pricing.error, saveFirm, setUnsaved, hasUnsaved],
  );

  return (
    <StudioContext.Provider value={value}>
      {children}
      {question && <AskDialog question={question} onClose={() => setQuestion(null)} />}
    </StudioContext.Provider>
  );
}

const MIN_REASON = 5;

function AskDialog({ question, onClose }: { question: Question; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (question.reasonLabel && reason.trim().length < MIN_REASON) {
      setError(`Gerekçe en az ${MIN_REASON} karakter olmalı.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const message = await question.run(reason.trim());
      onClose();
      if (message) toast.success(message);
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title={question.title} onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        {question.body}
        {question.reasonLabel && (
          <label className="st-field mt-4">
            <span>{question.reasonLabel}</span>
            <input className="st-input" value={reason} onChange={(e) => setReason(e.target.value)} />
            <small>İşlem geçmişinde görünür.</small>
          </label>
        )}
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className={`st-btn ${question.danger ? "danger" : "primary"}`} disabled={busy}>
            {busy ? "Kaydediliyor" : question.confirm}
          </button>
        </div>
      </form>
    </Modal>
  );
}
