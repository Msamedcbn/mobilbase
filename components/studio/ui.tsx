"use client";

import { useEffect, useRef } from "react";
import { daysBetween } from "@/lib/studio-date";
import { formatMoney } from "@/lib/studio-format";
import type { Firm } from "@/lib/studio-overview";
import { accessEnd, FIRM_STATUS_LABEL, firmStatus, type FirmStatus } from "@/lib/studio-tenant";

/** Tek pencere bileşeni. Kaydederken Esc ile kapanmaz. */
export function Modal({ title, onClose, busy, wide, children }: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`st-dialog ${wide ? "wide" : ""}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}

export function PageHead({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="st-head">
      <div>
        <h1>{title}</h1>
        {sub && <div className="st-sub">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

export function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`st-field ${wide ? "wide" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="st-empty">
      <b>{title}</b>
      {children}
    </div>
  );
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="st-empty" role="alert">
      <b>Veri yüklenemedi</b>
      {message}
      <div>
        <button className="st-btn" onClick={retry}>Yeniden dene</button>
      </div>
    </div>
  );
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Yükleniyor">
      {Array.from({ length: rows }, (_, i) => (
        <div className="st-line" key={i}>
          <span><i className="st-skel" style={{ width: `${68 - ((i * 17) % 34)}%`, height: 16 }} /></span>
          <i className="st-skel" style={{ width: 84, height: 16 }} />
        </div>
      ))}
    </div>
  );
}

const STATUS_TONE: Record<FirmStatus, string> = { FROZEN: "", EXPIRED: "red", TRIAL: "blue", ENDING: "amber", ACTIVE: "green", LEAD: "blue" };

export function FirmTag({ firm, today }: { firm: Firm; today: string }) {
  const status = firmStatus(firm.meta, today);
  const end = accessEnd(firm.meta);
  const left = end ? daysBetween(today, end) : 0;
  const text =
    status === "ENDING" ? (left === 0 ? "Bugün bitiyor" : `${left} gün kaldı`)
    : status === "TRIAL" && end ? `Deneme, ${left} gün`
    : firm.meta.leadStatus === "LOST" && status === "LEAD" ? "Kaybedildi"
    : FIRM_STATUS_LABEL[status];
  return <span className={`st-tag ${STATUS_TONE[status]}`}>{text}</span>;
}

export function Money({ amount }: { amount: number }) {
  return <span style={{ whiteSpace: "nowrap" }}>{formatMoney(amount)}</span>;
}

export function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" className="st-switch" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />
  );
}
