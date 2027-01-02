"use client";

import React, { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { ShopIcon } from "@/components/shop/icons";

interface TicketMessage {
  sender: "Tenant" | "Admin";
  body: string;
  date: string;
}

interface Ticket {
  id: string;
  title: string;
  category: "BUG" | "FEATURE" | "BILLING" | "OTHER";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
  messages: TicketMessage[];
  assignee?: string;
}

const OPEN_EVENT = "destek-ac";
/** Destek penceresini menüdeki düğme açar; içeriğin üstünde duran ayrı bir düğme yok. */
export const openSupport = () => window.dispatchEvent(new Event(OPEN_EVENT));

const CATEGORIES: Record<Ticket["category"], string> = {
  BUG: "Hata bildirimi",
  FEATURE: "Özellik isteği",
  BILLING: "Ödeme ve fatura",
  OTHER: "Diğer konular",
};
const STATUSES: Record<Ticket["status"], { label: string; badge: string }> = {
  OPEN: { label: "Yanıt bekliyor", badge: "badge-waiting" },
  IN_PROGRESS: { label: "İşlemde", badge: "badge-progress" },
  RESOLVED: { label: "Çözüldü", badge: "badge-ready" },
};

export function SupportBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "create" | "detail">("list");
  const [loading, setLoading] = useState(false);

  // New ticket form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Ticket["category"]>("OTHER");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  // Reply message
  const [replyMessage, setReplyMessage] = useState("");
  const [replying, setReplying] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const open = () => setIsOpen(true);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsOpen(false);
    window.addEventListener(OPEN_EVENT, open);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, open);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Fetch tickets
  const fetchTickets = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/tenant/tickets");
      if (res.ok) {
        const data = await res.json();
        setTickets(data.tickets || []);
      }
    } catch {
      if (!silent) toast.error("Destek talepleri yüklenemedi.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Poll for new messages when open
  useEffect(() => {
    if (isOpen) {
      fetchTickets(tickets.length > 0); // silent load if we already have tickets
      const interval = setInterval(() => {
        fetchTickets(true);
      }, 7000); // Poll every 7 seconds
      return () => clearInterval(interval);
    }
  }, [isOpen, tickets.length]);

  // Scroll to bottom of chat
  useEffect(() => {
    if (view === "detail" && selectedTicketId) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [view, selectedTicketId, tickets]);

  const activeTicket = tickets.find((t) => t.id === selectedTicketId);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error("Lütfen tüm alanları doldurun.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/tenant/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, category, message }),
      });
      if (res.ok) {
        const data = await res.json();
        toast.success("Destek talebiniz oluşturuldu.");
        setTitle("");
        setMessage("");
        setCategory("OTHER");
        setView("list");
        await fetchTickets();
        if (data.ticket) {
          setSelectedTicketId(data.ticket.id);
          setView("detail");
        }
      } else {
        toast.error("Talep gönderilemedi.");
      }
    } catch {
      toast.error("Sunucu hatası.");
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyMessage.trim() || !selectedTicketId) return;

    setReplying(true);
    try {
      const res = await fetch("/api/tenant/tickets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: selectedTicketId, message: replyMessage }),
      });
      if (res.ok) {
        setReplyMessage("");
        await fetchTickets(true); // silent update
      } else {
        toast.error("Cevap gönderilemedi.");
      }
    } catch {
      toast.error("Bağlantı hatası.");
    } finally {
      setReplying(false);
    }
  };

  if (!isOpen) return null;
  const inDetail = view === "detail" && activeTicket;

  return (
    <section className="support" role="dialog" aria-label="Destek">
      <header className="support-head">
        {view !== "list" && (
          <button type="button" className="icon-btn" onClick={() => setView("list")} aria-label="Taleplere dön">
            <ShopIcon name="geri" />
          </button>
        )}
        <h2>{inDetail ? activeTicket.title : view === "create" ? "Yeni destek talebi" : "Destek talepleriniz"}</h2>
        <button type="button" className="icon-btn" onClick={() => setIsOpen(false)} aria-label="Kapat">
          <ShopIcon name="kapat" />
        </button>
      </header>

      {view === "list" && (
        <div className="support-body">
          {loading && tickets.length === 0 ? (
            <p className="muted">Talepler yükleniyor…</p>
          ) : tickets.length === 0 ? (
            <p className="muted">Henüz talebiniz yok. Sorunuzu veya yaşadığınız hatayı yazın, VibeGSM ekibi buradan yanıtlar.</p>
          ) : (
            tickets.map((t) => (
              <button key={t.id} type="button" className="support-row" onClick={() => { setSelectedTicketId(t.id); setView("detail"); }}>
                <b>{t.title}</b>
                <span className={`badge ${STATUSES[t.status].badge}`}>{STATUSES[t.status].label}</span>
                <small>{CATEGORIES[t.category]}, {t.createdAt}</small>
              </button>
            ))
          )}
          <button type="button" className="primary-btn w-full" onClick={() => setView("create")}>Yeni talep aç</button>
        </div>
      )}

      {view === "create" && (
        <form onSubmit={handleCreateTicket} className="support-body">
          <label className="form-label">
            Konu
            <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label className="form-label">
            Kategori
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value as Ticket["category"])}>
              {Object.entries(CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="form-label">
            Mesajınız
            <textarea className="field" rows={6} value={message} onChange={(e) => setMessage(e.target.value)} required />
          </label>
          <button type="submit" disabled={sending} className="primary-btn w-full">{sending ? "Gönderiliyor…" : "Talebi gönder"}</button>
        </form>
      )}

      {inDetail && (
        <>
          <div className="support-body">
            <p className="muted">
              {STATUSES[activeTicket.status].label}
              {activeTicket.assignee ? `, ilgilenen: ${activeTicket.assignee}` : ""}
            </p>
            {activeTicket.messages.map((msg, idx) => (
              <div key={idx} className={`support-msg${msg.sender === "Tenant" ? " mine" : ""}`}>
                <small>{msg.sender === "Tenant" ? "Siz" : "VibeGSM"}, {msg.date}</small>
                <p>{msg.body}</p>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          <form onSubmit={handleSendReply} className="support-reply">
            <input
              className="field"
              aria-label="Yanıtınız"
              placeholder={activeTicket.status === "RESOLVED" ? "Yazarsanız talep yeniden açılır" : "Yanıtınızı yazın"}
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              disabled={replying}
              required
            />
            <button type="submit" disabled={replying || !replyMessage.trim()} className="primary-btn">Gönder</button>
          </form>
        </>
      )}
    </section>
  );
}
