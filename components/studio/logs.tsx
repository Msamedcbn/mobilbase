"use client";

import { useMemo, useState } from "react";
import { actionLabel, AuditList, type AuditLog } from "@/components/studio/audit";
import { useApi } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { LoadError, PageHead, Skeleton } from "@/components/studio/ui";
import { formatDateTime, searchKey } from "@/lib/studio-format";

type Status = { checkedAt: string; checks: Array<{ key: string; label: string; ok: boolean; detail: string }> };

export function Logs() {
  const { firms } = useStudio();
  const audit = useApi<{ logs: AuditLog[] }>("/api/studio/audit?take=200");
  const status = useApi<Status>("/api/studio/infrastructure");
  const [query, setQuery] = useState("");

  const names = useMemo(() => new Map((firms.data ?? []).map((f) => [f.id, f.fullName])), [firms.data]);
  const needle = searchKey(query.trim());
  const logs = (audit.data?.logs ?? []).filter((l) =>
    searchKey([actionLabel(l.action), l.detail, l.actor, names.get(l.targetId ?? "") ?? ""].join(" ")).includes(needle),
  );

  return (
    <>
      <PageHead title="Kayıtlar" />
      <div className="st-grid st-grid-main">
        <section className="st-sheet">
          <h2>İşlem geçmişi</h2>
          <input className="st-input mt-3 mb-2" type="search" aria-label="İşlem ara" placeholder="Firma, kişi veya işlem ara" value={query} onChange={(e) => setQuery(e.target.value)} />
          <AuditList state={audit} logs={logs} names={names} />
          {audit.data && audit.data.logs.length === 200 && <p className="st-sm st-mut mt-3">Son 200 işlem gösteriliyor.</p>}
        </section>
        <section className="st-sheet">
          <h2>Sistem durumu</h2>
          {status.error && !status.data ? (
            <LoadError message={status.error} retry={status.reload} />
          ) : !status.data ? (
            <Skeleton rows={3} />
          ) : (
            <>
              {status.data.checks.map((c) => (
                <div className="st-line" key={c.key}>
                  <div><p className="st-strong">{c.label}</p><p className="st-sm st-mut">{c.detail}</p></div>
                  <span className={`st-tag ${c.ok ? "green" : "red"}`}>{c.ok ? "Çalışıyor" : "Sorun var"}</span>
                </div>
              ))}
              <div className="st-line">
                <span className="st-sm st-mut">{formatDateTime(status.data.checkedAt)} itibarıyla</span>
                <button className="st-btn" onClick={status.reload}>Yeniden kontrol et</button>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
