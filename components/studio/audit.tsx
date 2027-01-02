"use client";

import { Empty, LoadError, Skeleton } from "@/components/studio/ui";
import type { Loaded } from "@/components/studio/client";
import { formatDateTime } from "@/lib/studio-format";

export type AuditLog = { id: string; createdAt: string; actor: string; action: string; targetType: string; targetId?: string | null; detail: string };

const ACTION: Record<string, string> = {
  LICENSE_EXTENDED: "Lisans uzatıldı",
  LICENSE_CHANGED: "Lisans değişti",
  MODULES_CHANGED: "Modüller değişti",
  LEDGER_ADDED: "Finans kaydı eklendi",
  LEDGER_UPDATED: "Finans kaydı değişti",
  LEDGER_REMOVED: "Finans kaydı silindi",
  LEAD_STAGE_CHANGED: "Satış aşaması değişti",
  TENANT_CREATED: "Firma eklendi",
  TENANT_DELETED: "Firma silindi",
  TENANT_FROZEN: "Firma donduruldu",
  TENANT_UNFROZEN: "Firma yeniden açıldı",
  PASSWORD_RESET: "Şifre sıfırlandı",
  PRICING_UPDATE: "Fiyatlar değişti",
  INVOICE_EMAILED: "E-posta gönderildi",
  PRICING_REVERT: "Eski fiyatlara dönüldü",
  TEAM_MEMBER_CREATED: "Ekip üyesi eklendi",
  TEAM_MEMBER_OPENED: "Ekip girişi açıldı",
  TEAM_MEMBER_CLOSED: "Ekip girişi kapatıldı",
  CAMPAIGN_CREATE: "Kampanya eklendi",
  CAMPAIGN_UPDATE: "Kampanya değişti",
  CAMPAIGN_DELETE: "Kampanya silindi",
  REFERRAL_CODE_CREATE: "Referans kodu eklendi",
  REFERRAL_CODE_UPDATE: "Referans kodu değişti",
  REFERRAL_CODE_DELETE: "Referans kodu silindi",
};
export const actionLabel = (action: string) => ACTION[action] ?? action;

export function AuditList({ state, logs, names }: { state: Loaded<unknown>; logs: AuditLog[]; names?: Map<string, string> }) {
  if (state.error && !state.data) return <LoadError message={state.error} retry={state.reload} />;
  if (!state.data) return <Skeleton />;
  if (!logs.length) return <Empty title="Kayıt yok">Lisans, modül, finans ve erişim değişiklikleri burada listelenir.</Empty>;
  return (
    <>
      {logs.map((log) => {
        const firm = log.targetId ? names?.get(log.targetId) : undefined;
        return (
          <div className="st-line stack" key={log.id} style={{ alignItems: "flex-start" }}>
            <div>
              <p><span className="st-strong">{actionLabel(log.action)}</span>{firm && <span className="st-mut">, {firm}</span>}</p>
              <p className="st-sm st-mut" style={{ overflowWrap: "anywhere" }}>{log.detail}</p>
            </div>
            <p className="st-sm st-mut md:text-right">{formatDateTime(log.createdAt)}<br />{log.actor}</p>
          </div>
        );
      })}
    </>
  );
}
