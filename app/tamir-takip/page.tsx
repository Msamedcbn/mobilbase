"use client";

import { recordStatusLabel } from "@/lib/shop-labels";
import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm-modal";

type Customer = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  notes: string | null;
};

type Device = {
  id: string;
  customerId: string;
  brand: string;
  model: string;
  storage: string | null;
  imei: string | null;
  color: string | null;
  conditionNote: string | null;
  customer?: Customer;
};

type RepairRecord = {
  id: string;
  deviceId: string;
  issueDescription: string;
  diagnosisNote: string | null;
  laborCost: number | string;
  partCost: number | string;
  totalCost: number | string;
  status: "RECEIVED" | "IN_PROGRESS" | "WAITING_PART" | "READY" | "DELIVERED" | "CANCELED";
  receivedAt: string;
  completedAt: string | null;
  device: Device & { customer: Customer };
  trackingToken?: string;
};

type CustomerHistoryResult = {
  customer: Customer;
  summary: {
    totalDebit: number;
    totalCredit: number;
    netBalance: number;
    repairCount: number;
    transactionCount: number;
    deviceCount: number;
  };
  timeline: Array<{
    id: string;
    date: string;
    kind: "ACCOUNT_ENTRY" | "REPAIR" | "TRANSACTION" | "INVOICE";
    title: string;
    amount: number | null;
    direction: "IN" | "OUT" | null;
    detail: string | null;
    status: string | null;
  }>;
};

const CHECKLIST_KEYS = [
  { key: "screen", label: "Ekran / Dokunmatik" },
  { key: "frontCam", label: "Ön Kamera" },
  { key: "backCam", label: "Arka Kamera" },
  { key: "wifi", label: "WiFi / Bluetooth" },
  { key: "speaker", label: "Ahize / Hoparlör" },
  { key: "mic", label: "Mikrofon" },
  { key: "network", label: "Şebeke / Sinyal" },
  { key: "battery", label: "Batarya Durumu" },
  { key: "buttons", label: "Tuşlar (Güç/Ses)" },
  { key: "chargingPort", label: "Şarj Soketi" },
];

const STATUS_LABELS: Record<string, string> = {
  RECEIVED: "Teslim Alındı",
  IN_PROGRESS: "Onarımda",
  WAITING_PART: "Parça Bekliyor",
  READY: "Teslime hazır",
  DELIVERED: "Teslim Edildi",
  CANCELED: "İptal Edildi",
};

const STATUS_COLORS: Record<string, string> = {
  RECEIVED: "#64748b",
  IN_PROGRESS: "#854d0e",
  WAITING_PART: "#9a3412",
  READY: "#047857",
  DELIVERED: "#475569",
  CANCELED: "#b91c1c",
};

interface PhoneVisualExpertiseProps {
  value: Record<string, "OK" | "BAD" | "NA">;
  onChange: React.Dispatch<React.SetStateAction<Record<string, "OK" | "BAD" | "NA">>>;
}

function PhoneVisualExpertise({ value, onChange }: PhoneVisualExpertiseProps) {
  const [hoveredPart, setHoveredPart] = useState<string | null>(null);

  const cycleState = (key: string) => {
    onChange((prev) => {
      const current = prev[key] || "NA";
      let next: "OK" | "BAD" | "NA" = "NA";
      if (current === "NA") next = "OK";
      else if (current === "OK") next = "BAD";
      else if (current === "BAD") next = "NA";
      return { ...prev, [key]: next };
    });
  };

  const getStylesForPart = (key: string) => {
    const state = value[key] || "NA";
    if (state === "OK") {
      return {
        fill: "rgba(16, 185, 129, 0.18)",
        stroke: "#10b981",
        strokeWidth: 2,
      };
    }
    if (state === "BAD") {
      return {
        fill: "rgba(239, 68, 68, 0.25)",
        stroke: "#ef4444",
        strokeWidth: 2.5,
        className: "part-interactive",
      };
    }
    return {
      fill: "#ffffff",
      stroke: "#94a3b8",
      strokeWidth: 1.5,
      strokeDasharray: "4 4",
    };
  };

  const partEvents = (key: string) => ({
    onClick: () => cycleState(key),
    onMouseEnter: () => setHoveredPart(key),
    onMouseLeave: () => setHoveredPart(null),
    style: { cursor: "pointer", transition: "all 0.25s ease" },
  });

  return (
    <div className="mx-auto mb-6 w-full max-w-[920px] rounded-xl border border-slate-200 bg-slate-50 p-4">
      <style>{`.part-interactive:hover { stroke-width: 3px; }`}</style>

      <div className="mb-3 flex flex-wrap items-start justify-center gap-6">
        {/* Front View */}
        <div className="text-center">
          <p className="mb-2 text-sm font-medium text-slate-700">Ön yüz</p>
          <svg width="128" height="224" viewBox="0 0 160 280" className="overflow-visible select-none">
            {/* Outer phone container rect (non-interactive) */}
            <rect x="10" y="10" width="140" height="260" rx="24" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2.5" />
            
            {/* Screen Area (screen) */}
            <rect x="16" y="26" width="128" height="228" rx="14" className="part-interactive" {...getStylesForPart("screen")} {...partEvents("screen")} />
            
            {/* Front Cam (frontCam) */}
            <circle cx="80" cy="38" r="6" className="part-interactive" {...getStylesForPart("frontCam")} {...partEvents("frontCam")} />
            
            {/* Speaker Grill (speaker) */}
            <rect x="65" y="14" width="30" height="4" rx="2" className="part-interactive" {...getStylesForPart("speaker")} {...partEvents("speaker")} />
            
            {/* Microphone (mic) */}
            <circle cx="45" cy="265" r="4" className="part-interactive" {...getStylesForPart("mic")} {...partEvents("mic")} />
            
            {/* Charging Port (chargingPort) */}
            <rect x="68" y="263" width="24" height="7" rx="3.5" className="part-interactive" {...getStylesForPart("chargingPort")} {...partEvents("chargingPort")} />
            
            {/* Buttons - Volume (Left) */}
            <rect x="4" y="65" width="6" height="20" rx="2" className="part-interactive" {...getStylesForPart("buttons")} {...partEvents("buttons")} />
            <rect x="4" y="90" width="6" height="20" rx="2" className="part-interactive" {...getStylesForPart("buttons")} {...partEvents("buttons")} />
            
            {/* Buttons - Power (Right) */}
            <rect x="150" y="75" width="6" height="30" rx="2" className="part-interactive" {...getStylesForPart("buttons")} {...partEvents("buttons")} />
          </svg>
        </div>

        {/* Back View */}
        <div className="text-center">
          <p className="mb-2 text-sm font-medium text-slate-700">Arka yüz</p>
          <svg width="128" height="224" viewBox="0 0 160 280" className="overflow-visible select-none">
            {/* Outer phone container rect (non-interactive) */}
            <rect x="10" y="10" width="140" height="260" rx="24" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2.5" />
            
            {/* Back Camera Module (non-interactive outline) */}
            <rect x="20" y="22" width="40" height="40" rx="10" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.5" />
            
            {/* Back Camera Lens (backCam) */}
            <circle cx="40" cy="42" r="10" className="part-interactive" {...getStylesForPart("backCam")} {...partEvents("backCam")} />
            <circle cx="40" cy="42" r="4" fill="#475569" opacity="0.6" pointerEvents="none" />
            
            {/* WiFi / Bluetooth Region (wifi) */}
            <rect x="90" y="22" width="42" height="40" rx="10" className="part-interactive" {...getStylesForPart("wifi")} {...partEvents("wifi")} />
            {/* Custom Wireless Icon */}
            <path d="M103 48 A 10 10 0 0 1 119 48 M106 44 A 6 6 0 0 1 116 44 M111 40 A 1 1 0 0 1 111 40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" pointerEvents="none" style={{ color: value.wifi === "NA" ? "#475569" : (value.wifi === "OK" ? "#10b981" : "#ef4444") }} />
            
            {/* Battery Outline & Cap (battery) */}
            <rect x="70" y="84" width="20" height="6" rx="2" className="part-interactive" {...getStylesForPart("battery")} {...partEvents("battery")} />
            <rect x="35" y="90" width="90" height="110" rx="8" className="part-interactive" {...getStylesForPart("battery")} {...partEvents("battery")} />
            {/* Lightning bolt inside battery */}
            <path d="M 82 132 L 74 148 L 80 148 L 78 162 L 88 144 L 82 144 Z" fill="currentColor" opacity="0.85" pointerEvents="none" style={{ color: value.battery === "NA" ? "#475569" : (value.battery === "OK" ? "#10b981" : "#ef4444") }} />
            
            {/* Network Antenna Bands (network) */}
            <rect x="10" y="72" width="140" height="6" className="part-interactive" {...getStylesForPart("network")} {...partEvents("network")} />
            <rect x="10" y="210" width="140" height="6" className="part-interactive" {...getStylesForPart("network")} {...partEvents("network")} />
            
            {/* Buttons - Volume (Right on Back) */}
            <rect x="150" y="65" width="6" height="20" rx="2" className="part-interactive" {...getStylesForPart("buttons")} {...partEvents("buttons")} />
            <rect x="150" y="90" width="6" height="20" rx="2" className="part-interactive" {...getStylesForPart("buttons")} {...partEvents("buttons")} />
            
            {/* Buttons - Power (Left on Back) */}
            <rect x="4" y="75" width="6" height="30" rx="2" className="part-interactive" {...getStylesForPart("buttons")} {...partEvents("buttons")} />
            
            {/* Charging Port (chargingPort) */}
            <rect x="68" y="263" width="24" height="7" rx="3.5" className="part-interactive" {...getStylesForPart("chargingPort")} {...partEvents("chargingPort")} />
          </svg>
        </div>
      </div>

      <p className="min-h-[24px] text-center text-sm text-slate-700" aria-live="polite">
        {hoveredPart ? (
          <>
            <strong className="font-semibold text-slate-900">{CHECKLIST_KEYS.find(k => k.key === hoveredPart)?.label}</strong>{": "}
            {value[hoveredPart] === "OK" ? "çalışıyor" : value[hoveredPart] === "BAD" ? "sorunlu" : "seçilmedi"}
          </>
        ) : (
          "Parçaya tıkladıkça durumu değişir: çalışıyor, sorunlu, seçilmedi."
        )}
      </p>

      <ul className="mt-2 flex flex-wrap justify-center gap-4 text-sm text-slate-700">
        <li className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm border-2 border-emerald-500 bg-emerald-100" />Çalışıyor</li>
        <li className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm border-2 border-red-500 bg-red-100" />Sorunlu</li>
        <li className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm border border-dashed border-slate-400 bg-white" />Seçilmedi</li>
      </ul>
    </div>
  );
}

export default function RepairPage() {
  const { confirm, confirmDialog } = useConfirm();
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [availableModels, setAvailableModels] = useState<Array<{ brand: string; model: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyResults, setHistoryResults] = useState<CustomerHistoryResult[]>([]);

  const [banks, setBanks] = useState<any[]>([]);
  const [editPaymentMethod, setEditPaymentMethod] = useState<"CASH" | "CREDIT_CARD" | "ON_ACCOUNT">("CASH");
  const [editBankAccountId, setEditBankAccountId] = useState<string>("");

  // Modal control states
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedRepair, setSelectedRepair] = useState<RepairRecord | null>(null);

  // New repair wizard state
  const [wizardStep, setWizardStep] = useState(1);
  const [customerMode, setCustomerMode] = useState<"SELECT" | "CREATE">("SELECT");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustEmail, setNewCustEmail] = useState("");
  const [newCustNotes, setNewCustNotes] = useState("");

  const [deviceMode, setDeviceMode] = useState<"SELECT" | "CREATE">("SELECT");
  const [selectedDeviceId, setSelectedDeviceId] = useState("");

  // A brand-new customer can never have registered devices, so "Kayıtlı Cihaz
  // Seç" is disabled for them (see the tab button below) — keep deviceMode in
  // sync so step-2 validation doesn't still expect a device SELECTion that the
  // UI no longer offers.
  useEffect(() => {
    if (customerMode === "CREATE") setDeviceMode("CREATE");
  }, [customerMode]);
  const [newDevBrand, setNewDevBrand] = useState("");
  const [newDevModel, setNewDevModel] = useState("");
  const [newDevStorage, setNewDevStorage] = useState("128GB");
  const [newDevImei, setNewDevImei] = useState("");
  const [newDevColor, setNewDevColor] = useState("");
  const [newDevCondNote, setNewDevCondNote] = useState("");

  const [checklist, setChecklist] = useState<Record<string, "OK" | "BAD" | "NA">>({
    screen: "NA",
    frontCam: "NA",
    backCam: "NA",
    wifi: "NA",
    speaker: "NA",
    mic: "NA",
    network: "NA",
    battery: "NA",
    buttons: "NA",
    chargingPort: "NA",
  });
  const [issueDescription, setIssueDescription] = useState("");
  const [laborCost, setLaborCost] = useState("0");
  const [partCost, setPartCost] = useState("0");
  const [initialStatus, setInitialStatus] = useState<"RECEIVED" | "IN_PROGRESS" | "WAITING_PART" | "READY" | "DELIVERED" | "CANCELED">("RECEIVED");

  // AI Recommendation State
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{ laborCost: number; partCost: number; predictedTime: string; possibleParts: string[]; reasoning: string } | null>(null);

  async function handleAiRecommendation() {
    if (!issueDescription) {
      toast.warning("Lütfen önce arıza açıklamasını yazın.");
      return;
    }
    setAiLoading(true);
    setAiResult(null);
    try {
      let brand = "";
      let model = "";
      if (deviceMode === "CREATE") {
        brand = newDevBrand;
        model = newDevModel;
      } else if (selectedDeviceId) {
        const selectedDev = devices.find(d => d.id === selectedDeviceId);
        if (selectedDev) {
          brand = selectedDev.brand;
          model = selectedDev.model;
        }
      }

      const res = await fetch("/api/repairs/ai-recommendation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueDescription, brand, model }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Yapay zeka önerisi alınamadı.");

      setLaborCost(String(data.laborCost));
      setPartCost(String(data.partCost));
      setAiResult(data);
      toast.success("Yapay zeka fiyatlandırma ve teşhis önerisi uygulandı.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Öneri alınamadı.");
    } finally {
      setAiLoading(false);
    }
  }

  // Detail Modal Update Form State
  const [editStatus, setEditStatus] = useState<"RECEIVED" | "IN_PROGRESS" | "WAITING_PART" | "READY" | "DELIVERED" | "CANCELED">("RECEIVED");
  const [editLabor, setEditLabor] = useState("0");
  const [editPart, setEditPart] = useState("0");
  const [editIssue, setEditIssue] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [editChecklist, setEditChecklist] = useState<Record<string, "OK" | "BAD" | "NA">>({});
  const [editCustomNote, setEditCustomNote] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [repRes, custRes, devRes, modelRes, settingsRes, bankRes, meRes] = await Promise.all([
        fetch("/api/repairs"),
        fetch("/api/customers"),
        fetch("/api/devices"),
        fetch("/api/device-models").catch(() => null),
        fetch("/api/settings").catch(() => null),
        fetch("/api/banks").catch(() => null),
        fetch("/api/auth/me").catch(() => null),
      ]);
      const [repData, custData, devData, modelData, settingsData, bankData, meData] = await Promise.all([
        repRes.json(),
        custRes.json(),
        devRes.json(),
        modelRes ? modelRes.json() : [],
        settingsRes ? settingsRes.json() : null,
        bankRes ? bankRes.json() : null,
        meRes ? meRes.json() : null,
      ]);

      setRepairs(Array.isArray(repData) ? repData : []);
      setCustomers(custData.data ?? (Array.isArray(custData) ? custData : []));
      setDevices(devData.data ?? (Array.isArray(devData) ? devData : []));
      setAvailableModels(Array.isArray(modelData) ? modelData : []);
      setSettings(settingsData?.data || settingsData || null);
      if (meData?.tenantName) setTenantName(meData.tenantName);

      const loadedBanksRaw = bankData?.data ?? bankData;
      const loadedBanks = Array.isArray(loadedBanksRaw) ? loadedBanksRaw : [];
      setBanks(loadedBanks);
    } catch {
      toast.error("Teknik servis verileri yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCustomerHistorySearch() {
    const q = historyQuery.trim();
    if (q.length < 2) {
      toast.warning("Müşteri adı için en az 2 karakter girin.");
      return;
    }
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/customers/history?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Müşteri geçmişi getirilemedi.");
      setHistoryResults(Array.isArray(data.items) ? data.items : []);
      if (!data.items?.length) toast.info("Aramaya uygun müşteri bulunamadı.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Müşteri geçmişi getirilemedi.");
    } finally {
      setHistoryLoading(false);
    }
  }

  // Filtered repairs
  const filteredRepairs = useMemo(() => {
    return repairs.filter((r) => {
      const query = search.toLowerCase().trim();
      const matchSearch =
        !query ||
        r.device.customer.fullName.toLowerCase().includes(query) ||
        r.device.customer.phone.includes(query) ||
        r.device.brand.toLowerCase().includes(query) ||
        r.device.model.toLowerCase().includes(query) ||
        (r.device.imei && r.device.imei.includes(query)) ||
        r.issueDescription.toLowerCase().includes(query);

      const matchStatus = statusFilter === "ALL" || r.status === statusFilter;

      const receivedDate = new Date(r.receivedAt);
      const matchFrom = !dateFrom || receivedDate >= new Date(`${dateFrom}T00:00:00`);
      const matchTo = !dateTo || receivedDate <= new Date(`${dateTo}T23:59:59.999`);

      return matchSearch && matchStatus && matchFrom && matchTo;
    });
  }, [repairs, search, statusFilter, dateFrom, dateTo]);

  // Statistics
  const stats = useMemo(() => {
    let active = 0;
    let ready = 0;
    let deliveredToday = 0;
    const today = new Date().toDateString();

    repairs.forEach((r) => {
      if (["RECEIVED", "IN_PROGRESS", "WAITING_PART"].includes(r.status)) {
        active++;
      } else if (r.status === "READY") {
        ready++;
      } else if (r.status === "DELIVERED") {
        const completedDate = r.completedAt ? new Date(r.completedAt).toDateString() : "";
        if (completedDate === today) {
          deliveredToday++;
        }
      }
    });

    return { active, ready, deliveredToday };
  }, [repairs]);

  // Devices of selected customer
  const selectedCustomerDevices = useMemo(() => {
    if (!selectedCustomerId) return [];
    return devices.filter((d) => d.customerId === selectedCustomerId);
  }, [devices, selectedCustomerId]);

  function parseDiagnosis(note: string | null) {
    if (!note) return { checklist: {} as Record<string, "OK" | "BAD" | "NA">, note: "" };
    try {
      if (note.startsWith("{")) {
        const parsed = JSON.parse(note);
        return {
          checklist: (parsed.checklist || {}) as Record<string, "OK" | "BAD" | "NA">,
          note: parsed.note || "",
        };
      }
    } catch {
      // fallback
    }
    return { checklist: {} as Record<string, "OK" | "BAD" | "NA">, note: note };
  }

  // Handle opening detail modal
  function openDetail(repair: RepairRecord) {
    setSelectedRepair(repair);
    setEditStatus(repair.status);
    setEditLabor(String(repair.laborCost));
    setEditPart(String(repair.partCost));
    setEditIssue(repair.issueDescription);
    const parsed = parseDiagnosis(repair.diagnosisNote);
    setEditChecklist(parsed.checklist);
    setEditCustomNote(parsed.note);
    
    // Initialize payment states
    setEditPaymentMethod("CASH");
    if (banks && banks.length > 0) {
      setEditBankAccountId(banks[0].id);
    } else {
      setEditBankAccountId("");
    }
    
    setIsDetailModalOpen(true);
  }

  // Create Flow
  async function handleCreateRepair() {
    setLoading(true);
    try {
      let finalCustId = selectedCustomerId;
      let finalDevId = selectedDeviceId;

      // 1. Create customer if new
      if (customerMode === "CREATE") {
        if (!newCustName || !newCustPhone) {
          toast.warning("Müşteri adı ve telefonu zorunludur.");
          setLoading(false);
          return;
        }
        const res = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: newCustName,
            phone: newCustPhone,
            email: newCustEmail,
            notes: newCustNotes,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Müşteri oluşturulamadı.");
        finalCustId = json.id || json.data?.id;
      }

      if (!finalCustId) {
        toast.warning("Lütfen bir müşteri seçin veya oluşturun.");
        setLoading(false);
        return;
      }

      // 2. Create device if new
      if (deviceMode === "CREATE") {
        if (!newDevBrand || !newDevModel) {
          toast.warning("Cihaz Marka ve Model alanları zorunludur.");
          setLoading(false);
          return;
        }
        const res = await fetch("/api/devices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: finalCustId,
            brand: newDevBrand,
            model: newDevModel,
            storage: newDevStorage,
            imei: newDevImei || null,
            color: newDevColor || null,
            conditionNote: newDevCondNote || null,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Cihaz oluşturulamadı.");
        finalDevId = json.id || json.data?.id;
      }

      if (!finalDevId) {
        toast.warning("Lütfen bir cihaz seçin veya oluşturun.");
        setLoading(false);
        return;
      }

      if (!issueDescription) {
        toast.warning("Arıza açıklaması boş bırakılamaz.");
        setLoading(false);
        return;
      }

      // 3. Create Repair Record
      const total = Number(laborCost) + Number(partCost);
      const diagnosisString = JSON.stringify({ checklist, note: newDevCondNote });

      const res = await fetch("/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: finalDevId,
          issueDescription,
          diagnosisNote: diagnosisString,
          laborCost: Number(laborCost),
          partCost: Number(partCost),
          totalCost: total,
          status: initialStatus,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Servis kaydı oluşturulamadı.");

      toast.success("Teknik servis kaydı başarıyla oluşturuldu.");
      setIsNewModalOpen(false);
      
      if (settings?.whatsappEnabled) {
        const wantsNotify = await confirm("Cihazı teslim aldığınızı müşteriye WhatsApp'tan bildirelim mi?", { confirmLabel: "Mesajı aç", cancelLabel: "Gerek yok" });
        if (wantsNotify) {
          const createdRepair = json.data || json;
          const targetCust = customerMode === "CREATE" 
            ? { fullName: newCustName, phone: newCustPhone } 
            : customers.find(c => c.id === selectedCustomerId);
          
          const targetDev = deviceMode === "CREATE"
            ? { brand: newDevBrand, model: newDevModel }
            : devices.find(d => d.id === selectedDeviceId);

          const tempRecord = {
            ...createdRepair,
            device: {
              ...targetDev,
              customer: targetCust
            }
          };
          sendWhatsAppNotification(tempRecord);
        }
      }

      resetWizard();
      fetchData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "İşlem başarısız.");
    } finally {
      setLoading(false);
    }
  }

  function resetWizard() {
    setWizardStep(1);
    setCustomerMode("SELECT");
    setSelectedCustomerId("");
    setNewCustName("");
    setNewCustPhone("");
    setNewCustEmail("");
    setNewCustNotes("");

    setDeviceMode("SELECT");
    setSelectedDeviceId("");
    setNewDevBrand("");
    setNewDevModel("");
    setNewDevStorage("128GB");
    setNewDevImei("");
    setNewDevColor("");
    setNewDevCondNote("");

    setChecklist({
      screen: "NA",
      frontCam: "NA",
      backCam: "NA",
      wifi: "NA",
      speaker: "NA",
      mic: "NA",
      network: "NA",
      battery: "NA",
      buttons: "NA",
      chargingPort: "NA",
    });
    setIssueDescription("");
    setLaborCost("0");
    setPartCost("0");
    setInitialStatus("RECEIVED");
    setAiResult(null);
    setAiLoading(false);
  }

  // Update flow
  async function handleUpdateRepair() {
    if (!selectedRepair) return;
    setSavingEdit(true);

    try {
      const total = Number(editLabor) + Number(editPart);
      const diagnosisString = JSON.stringify({ checklist: editChecklist, note: editCustomNote });

      const res = await fetch(`/api/repairs/${selectedRepair.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          laborCost: Number(editLabor),
          partCost: Number(editPart),
          totalCost: total,
          issueDescription: editIssue,
          diagnosisNote: diagnosisString,
          completedAt: editStatus === "DELIVERED" ? new Date().toISOString() : selectedRepair.completedAt,
          paymentMethod: editStatus === "DELIVERED" ? editPaymentMethod : undefined,
          bankAccountId: (editStatus === "DELIVERED" && (editPaymentMethod === "CASH" || editPaymentMethod === "CREDIT_CARD")) ? editBankAccountId : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Güncelleme başarısız.");

      toast.success("Servis kaydı güncellendi.");
      setIsDetailModalOpen(false);
      
      if ((editStatus === "READY" || editStatus === "DELIVERED") && settings?.whatsappEnabled) {
        const wantsNotify = await confirm("Yeni durumu müşteriye WhatsApp'tan bildirelim mi?", { confirmLabel: "Mesajı aç", cancelLabel: "Gerek yok" });
        if (wantsNotify) {
          const tempRecord = {
            ...selectedRepair,
            status: editStatus,
            totalCost: total,
          };
          sendWhatsAppNotification(tempRecord);
        }
      }

      fetchData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "İşlem başarısız.");
    } finally {
      setSavingEdit(false);
    }
  }

  // Trigger WhatsApp
  function sendWhatsAppNotification(repair: RepairRecord) {
    if (!settings || !settings.whatsappEnabled || !settings.whatsappNumber) {
      toast.error("WhatsApp bildirim entegrasyonu kurulmamış veya aktif edilmemiş. Lütfen Ayarlar sayfasından kurulumu tamamlayın.");
      return;
    }

    const cust = repair.device.customer;
    let phoneNum = cust.phone.replace(/\D/g, "");
    if (phoneNum.length === 10 && phoneNum.startsWith("5")) {
      phoneNum = "90" + phoneNum;
    }

    const defaultTpl = "Merhaba {ad_soyad}, {cihaz_marka} {cihaz_model} cihazınızın teknik servis durumu güncellendi. Durum: {durum}. Toplam Tutar: {tutar} TL. Canlı takip: {takip_linki} Bilgi almak için bizi arayabilirsiniz. İyi günler dileriz. - VibeGSM";
    let message = settings.repairTemplate || defaultTpl;

    const trackingUrl = repair.trackingToken
      ? `${window.location.origin}/servis/${repair.id}?t=${repair.trackingToken}`
      : "";

    message = message
      .replace(/{ad_soyad}/g, cust.fullName)
      .replace(/{cihaz_marka}/g, repair.device.brand)
      .replace(/{cihaz_model}/g, repair.device.model)
      .replace(/{durum}/g, STATUS_LABELS[repair.status])
      .replace(/{tutar}/g, Number(repair.totalCost).toLocaleString("tr-TR"))
      .replace(/{servis_no}/g, getNumericServiceNo(repair))
      .replace(/{takip_linki}/g, trackingUrl);

    // Older/custom templates may not include {takip_linki} at all — append the
    // link anyway so the promised "live tracking link" actually gets sent.
    if (trackingUrl && !message.includes(trackingUrl)) {
      message = `${message}\n\nCanlı takip: ${trackingUrl}`;
    }

    const encoded = encodeURIComponent(message);
    window.open(`https://api.whatsapp.com/send?phone=${phoneNum}&text=${encoded}`, "_blank");
  }

  function getNumericServiceNo(repair: RepairRecord) {
    const datePart = new Date(repair.receivedAt).toISOString().slice(0, 10).replace(/-/g, "");
    let hash = 0;
    for (let i = 0; i < repair.id.length; i++) {
      hash = (hash * 31 + repair.id.charCodeAt(i)) % 1000000;
    }
    return `${datePart}${String(Math.abs(hash)).padStart(6, "0")}`;
  }

  // Fiş yazdırma templates (80mm)
  function printKabulFisi(repair: RepairRecord) {
    const iframe = document.createElement("iframe");
    iframe.style.position = "absolute";
    iframe.style.width = "0px";
    iframe.style.height = "0px";
    iframe.style.border = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (!doc) return;

    const parsed = parseDiagnosis(repair.diagnosisNote);
    const checklistHtml = CHECKLIST_KEYS.map((ck) => {
      const state = parsed.checklist[ck.key] || "NA";
      const displayState = state === "OK" ? "ÇALIŞIYOR" : state === "BAD" ? "SORUNLU" : "KONTROL EDİLMEDİ";
      return `<tr><td style="padding: 3px 0; font-size: 12px; border-bottom: 1px dotted #ccc;">${ck.label}</td><td style="text-align: right; font-weight: bold; font-size: 12px; border-bottom: 1px dotted #ccc;">${displayState}</td></tr>`;
    }).join("");

    const dateStr = new Date(repair.receivedAt).toLocaleString("tr-TR");

    const serviceNo = getNumericServiceNo(repair);
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Servis Kabul Belgesi #${serviceNo}</title>
        <style>
          @page { size: 80mm auto; margin: 0; }
          body {
            font-family: Arial, Helvetica, sans-serif;
            width: 74mm;
            margin: 0 auto;
            padding: 12px 5px;
            color: #0f172a;
            background: #fff;
            font-size: 12px;
            line-height: 1.4;
          }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .bold { font-weight: bold; }
          .mono { font-family: 'Courier New', Courier, monospace; letter-spacing: .2px; }
          .header { margin-bottom: 10px; border: 1px solid #0f172a; border-radius: 6px; padding: 8px; }
          .title { font-size: 14px; font-weight: 800; margin: 0 0 3px; }
          .info-table, .checklist-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          .info-table td { padding: 2px 0; }
          .section-title { font-weight: 800; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 4px; margin: 10px 0 6px; padding: 4px 6px; text-transform: uppercase; font-size: 11px; }
          .disclaimer { font-size: 9px; text-align: justify; margin-top: 10px; border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 6px; padding: 7px; line-height: 1.35; }
          .signatures { display: flex; justify-content: space-between; margin-top: 22px; font-size: 10px; }
          .signatures div { width: 30mm; text-align: center; border-top: 1px solid #94a3b8; padding-top: 3px; }
        </style>
      </head>
      <body>
        <div class="header text-center">
          <div style="font-size: 15px; font-weight: 800; margin-bottom: 2px;">${(settings?.storeName || tenantName || "Teknik Servis").toUpperCase()}</div>
          <div class="title">SERVIS KABUL BELGESI</div>
          <div style="font-size: 10px; font-weight: 600;">Teknik Servis Giris Formu</div>
          <div class="mono" style="font-size: 11px; margin-top: 4px;">No: ${serviceNo}</div>
        </div>

        <table class="info-table">
          <tr><td class="bold">Tarih:</td><td class="text-right">${dateStr}</td></tr>
          <tr><td class="bold">Müşteri:</td><td class="text-right">${repair.device.customer.fullName}</td></tr>
          <tr><td class="bold">Telefon:</td><td class="text-right">${repair.device.customer.phone}</td></tr>
        </table>

        <div class="section-title">Cihaz Bilgileri</div>
        <table class="info-table">
          <tr><td class="bold">Model:</td><td class="text-right">${repair.device.brand} ${repair.device.model} ${repair.device.storage || ""}</td></tr>
          <tr><td class="bold">IMEI:</td><td class="text-right">${repair.device.imei || "-"}</td></tr>
          <tr><td class="bold">Renk:</td><td class="text-right">${repair.device.color || "-"}</td></tr>
        </table>

        <div class="section-title">Arıza & Ön Kontrol Raporu</div>
        <div style="font-size: 12px; margin-bottom: 8px;"><span class="bold">Şikayet:</span> ${repair.issueDescription}</div>
        <table class="checklist-table">
          ${checklistHtml}
        </table>
        ${parsed.note ? `<div style="font-size: 11px; margin-top: 5px;"><span class="bold">Teknisyen Notu:</span> ${parsed.note}</div>` : ""}

        <div class="disclaimer">
          <strong>SERVİS KOŞULLARI:</strong><br/>
          1. Yedek alınmayan verilerden servisimiz kesinlikle sorumlu tutulamaz.<br/>
          2. Cihaz onarımı esnasında (özellikle darbe almış ve sıvı teması olan cihazlarda) oluşabilecek entegre arızalarından dükkanımız sorumlu değildir.<br/>
          3. 90 gün içerisinde teslim alınmayan cihazlardan firmamız mesuliyet kabul etmez.
        </div>

        <div class="signatures">
          <div>Müşteri İmza</div>
          <div>Teslim Alan</div>
        </div>
      </body>
      </html>
    `;

    doc.open();
    doc.write(html);
    doc.close();

    iframe.contentWindow?.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 1000);
    }, 300);
  }

  function printTeslimFisi(repair: RepairRecord) {
    const iframe = document.createElement("iframe");
    iframe.style.position = "absolute";
    iframe.style.width = "0px";
    iframe.style.height = "0px";
    iframe.style.border = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (!doc) return;

    const dateStr = new Date().toLocaleString("tr-TR");
    const labor = Number(repair.laborCost);
    const part = Number(repair.partCost);
    const total = Number(repair.totalCost);

    const serviceNo = getNumericServiceNo(repair);
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Servis Teslim Belgesi #${serviceNo}</title>
        <style>
          @page { size: 80mm auto; margin: 0; }
          body {
            font-family: Arial, Helvetica, sans-serif;
            width: 74mm;
            margin: 0 auto;
            padding: 12px 5px;
            color: #0f172a;
            background: #fff;
            font-size: 12px;
            line-height: 1.4;
          }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .bold { font-weight: bold; }
          .mono { font-family: 'Courier New', Courier, monospace; letter-spacing: .2px; }
          .header { margin-bottom: 10px; border: 1px solid #0f172a; border-radius: 6px; padding: 8px; }
          .title { font-size: 14px; font-weight: 800; margin: 0 0 3px; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          .info-table td { padding: 2px 0; }
          .section-title { font-weight: 800; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 4px; margin: 10px 0 6px; padding: 4px 6px; text-transform: uppercase; font-size: 11px; }
          .totals-box { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 6px; padding: 7px; margin-top: 10px; }
          .totals-row { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 2px; }
          .signatures { display: flex; justify-content: space-between; margin-top: 22px; font-size: 10px; }
          .signatures div { width: 30mm; text-align: center; border-top: 1px solid #94a3b8; padding-top: 3px; }
        </style>
      </head>
      <body>
        <div class="header text-center">
          <div style="font-size: 15px; font-weight: 800; margin-bottom: 2px;">${(settings?.storeName || tenantName || "Teknik Servis").toUpperCase()}</div>
          <div class="title">SERVIS TESLIM BELGESI</div>
          <div style="font-size: 10px; font-weight: 600;">Onarim Sonrasi Teslim Formu</div>
          <div class="mono" style="font-size: 11px; margin-top: 4px;">No: ${serviceNo}</div>
        </div>

        <table class="info-table">
          <tr><td class="bold">Teslim Tarihi:</td><td class="text-right">${dateStr}</td></tr>
          <tr><td class="bold">Müşteri:</td><td class="text-right">${repair.device.customer.fullName}</td></tr>
          <tr><td class="bold">Model:</td><td class="text-right">${repair.device.brand} ${repair.device.model}</td></tr>
          <tr><td class="bold">IMEI:</td><td class="text-right">${repair.device.imei || "-"}</td></tr>
        </table>

        <div class="section-title">Yapılan İşlemler</div>
        <div style="font-size: 12px; margin-bottom: 10px;">${repair.issueDescription} onarımı tamamlanmış ve cihaz test edilerek teslim edilmiştir.</div>

        <div class="totals-box">
          <div class="totals-row"><span>İşçilik Tutarı:</span><span>${labor.toLocaleString("tr-TR")} TL</span></div>
          <div class="totals-row"><span>Yedek Parça:</span><span>${part.toLocaleString("tr-TR")} TL</span></div>
          <div class="totals-row bold" style="font-size: 15px; margin-top: 4px; border-top: 1px dotted #000; padding-top: 4px;">
            <span>TOPLAM TUTAR:</span>
            <span>${total.toLocaleString("tr-TR")} TL</span>
          </div>
        </div>

        <div style="font-size: 10px; text-align: center; margin-top: 15px;">Onarılan parçalar 6 Ay servisimiz garantisi altındadır.</div>

        <div class="signatures">
          <div>Müşteri İmza</div>
          <div>Teslim Eden</div>
        </div>
      </body>
      </html>
    `;

    doc.open();
    doc.write(html);
    doc.close();

    iframe.contentWindow?.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 1000);
    }, 300);
  }

  return (
    <section className="space-y-5">
      {/* Page Header Cards */}
      <div className="page-head">
        <div>
          <h1>Teknik Servis</h1>
          <p>Tamire alınan cihazlar, kontrol sonuçları ve onarım durumu.</p>
        </div>
        <button onClick={() => { resetWizard(); setIsNewModalOpen(true); }} className="primary-btn">
          Yeni Servis Kaydı
        </button>
      </div>

      <dl className="panel grid grid-cols-2 gap-5 p-5 lg:grid-cols-4">
        <div className="figure small">
          <dt>Tamirdeki cihaz</dt>
          <dd>{stats.active}</dd>
          <p>Parça bekleyenler dahil</p>
        </div>
        <div className="figure small">
          <dt>Teslime hazır</dt>
          <dd>{stats.ready}</dd>
        </div>
        <div className="figure small">
          <dt>Bugün teslim edilen</dt>
          <dd>{stats.deliveredToday}</dd>
        </div>
        <div className="figure small">
          <dt>Toplam servis kaydı</dt>
          <dd>{repairs.length}</dd>
        </div>
      </dl>

      {/* Control panel: Search & Filters */}
      <div className="panel grid gap-4 p-4">
        <div className="segments max-w-full justify-self-start overflow-x-auto" role="group" aria-label="Servis durumu">
          {["ALL", "RECEIVED", "IN_PROGRESS", "WAITING_PART", "READY", "DELIVERED", "CANCELED"].map((st) => (
            <button key={st} type="button" aria-pressed={statusFilter === st} onClick={() => setStatusFilter(st)}>
              {st === "ALL" ? "Tümü" : STATUS_LABELS[st]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="form-label w-full sm:w-80">
            Ara
            <input className="field" placeholder="Müşteri, model, IMEI ya da arıza" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label className="form-label">
            Kayıt tarihi, ilk gün
            <input type="date" className="field" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className="form-label">
            Son gün
            <input type="date" className="field" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
          {(dateFrom || dateTo) && (
            <button type="button" className="plain-btn" onClick={() => { setDateFrom(""); setDateTo(""); }}>Tarihi temizle</button>
          )}
        </div>
      </div>

      <div className="panel p-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void handleCustomerHistorySearch(); }}>
          <label className="form-label w-full sm:w-80">
            Müşterinin bütün geçmişi
            <input className="field" placeholder="Ad ya da telefon" value={historyQuery} onChange={(e) => setHistoryQuery(e.target.value)} />
          </label>
          <button className="plain-btn" disabled={historyLoading}>{historyLoading ? "Aranıyor…" : "Geçmişi göster"}</button>
        </form>

        {historyResults.length > 0 && (
          <div className="mt-4 grid gap-3">
            {historyResults.map((item) => (
              <div key={item.customer.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong>{item.customer.fullName}</strong>
                    <div className="text-xs text-slate-600">{item.customer.phone}</div>
                  </div>
                  <div className="text-xs text-slate-600">
                    Borç: <strong className="tabular-nums">{Number(item.summary.totalDebit).toLocaleString("tr-TR")} TL</strong> | Tahsilat:{" "}
                    <strong className="tabular-nums">{Number(item.summary.totalCredit).toLocaleString("tr-TR")} TL</strong> | Net:{" "}
                    <strong className="tabular-nums">{Number(item.summary.netBalance).toLocaleString("tr-TR")} TL</strong>
                  </div>
                </div>

                <div className="mt-2 text-xs text-slate-600">
                  Tamir: <span className="tabular-nums">{item.summary.repairCount}</span> | İşlem: <span className="tabular-nums">{item.summary.transactionCount}</span> | Cihaz: <span className="tabular-nums">{item.summary.deviceCount}</span>
                </div>

                <div className="mt-2 overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Tarih</th>
                        <th>Tip</th>
                        <th>Açıklama</th>
                        <th>Tutar</th>
                        <th>Durum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {item.timeline.slice(0, 20).map((row) => (
                        <tr key={row.id}>
                          <td className="tabular-nums text-xs">{new Date(row.date).toLocaleString("tr-TR")}</td>
                          <td>{row.kind}</td>
                          <td>{row.title}{row.detail ? ` - ${row.detail}` : ""}</td>
                          <td className="tabular-nums">{row.amount == null ? "-" : `${Number(row.amount).toLocaleString("tr-TR")} TL`}</td>
                          <td>{row.status ? recordStatusLabel(row.status) : "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Repairs Table / Cards */}
      {loading ? (
        <div className="panel p-12 text-center text-slate-500">Veriler yükleniyor...</div>
      ) : filteredRepairs.length === 0 ? (
        <div className="panel"><div className="empty-box">{repairs.length === 0 ? "Henüz servis kaydı yok." : "Bu aramaya uyan kayıt yok."}</div></div>
      ) : (
        <div className="panel overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kayıt</th>
                  <th>Müşteri</th>
                  <th>Cihaz</th>
                  <th>Şikayet / Arıza</th>
                  <th>Durum</th>
                  <th>Ücret</th>
                  <th><span className="sr-only">İşlem</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredRepairs.map((item) => {
                  const statusLabel = STATUS_LABELS[item.status] || item.status;
                  const color = STATUS_COLORS[item.status] || "var(--muted)";
                  return (
                    <tr key={item.id} className="cursor-pointer" onClick={() => openDetail(item)}>
                      <td className="tabular-nums">
                        <div className="font-semibold text-slate-700">#{getNumericServiceNo(item)}</div>
                        <div className="text-xs text-slate-600">{new Date(item.receivedAt).toLocaleDateString("tr-TR")}</div>
                      </td>
                      <td>
                        <div className="font-semibold text-slate-800">{item.device.customer.fullName}</div>
                        <div className="text-xs text-slate-600 tabular-nums">{item.device.customer.phone}</div>
                      </td>
                      <td>
                        <div className="font-semibold text-slate-800">{item.device.brand} {item.device.model}</div>
                        <div className="text-xs text-slate-600">IMEI: <span className="tabular-nums">{item.device.imei || "-"}</span></div>
                      </td>
                      <td className="max-w-[220px] overflow-hidden text-ellipsis whitespace-nowrap">
                        {item.issueDescription}
                      </td>
                      <td>
                        <span
                          className="inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold"
                          style={{
                            backgroundColor: color + "1a",
                            color: color,
                          }}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap tabular-nums font-bold text-slate-900">
                        {Number(item.totalCost).toLocaleString("tr-TR")} TL
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => openDetail(item)}
                          className="plain-btn"
                        >
                          Aç
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 1. NEW SERVICE RECORD MODAL (WIZARD) */}
      {isNewModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 grid place-items-center z-50 p-4 animate-fade-in">
          <div className="panel w-full max-w-2xl max-h-[90vh] flex flex-col p-0 border border-slate-200 shadow-2xl bg-white overflow-hidden rounded-xl">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
              <div>
                <h3 className="m-0 text-lg font-bold text-slate-900">Yeni Servis Kaydı</h3>
                <p className="m-0 text-slate-500 text-xs mt-0.5">Müşteri, cihaz ve arıza bilgisini girin.</p>
              </div>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="text-slate-500 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors w-8 h-8 rounded-full flex items-center justify-center text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <ol className="flex gap-5 border-b border-slate-200 px-6">
              {["Müşteri", "Cihaz", "Arıza"].map((label, idx) => (
                <li
                  key={label}
                  aria-current={wizardStep === idx + 1 ? "step" : undefined}
                  className={`-mb-px border-b-2 py-3 text-sm font-semibold ${wizardStep === idx + 1 ? "border-blue-700 text-blue-700" : "border-transparent text-slate-500"}`}
                >
                  {label}
                </li>
              ))}
            </ol>

            {/* Content Scroll Area */}
            <div className="p-6 overflow-y-auto flex-1 bg-white">
              {/* STEP 1: CUSTOMER */}
              {wizardStep === 1 && (
                <div className="grid gap-5">
                  <div className="flex gap-3 bg-slate-100/80 p-1 rounded-xl border border-slate-200/50">
                    <button
                      type="button"
                      onClick={() => setCustomerMode("SELECT")}
                      className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                        customerMode === "SELECT" 
                          ? "bg-white text-slate-900 shadow-sm border border-slate-200/30" 
                          : "text-slate-600 hover:text-slate-800"
                      }`}
                    >
                      Mevcut Müşteri Seç
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomerMode("CREATE")}
                      className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                        customerMode === "CREATE" 
                          ? "bg-white text-slate-900 shadow-sm border border-slate-200/30" 
                          : "text-slate-600 hover:text-slate-800"
                      }`}
                    >
                      Yeni Müşteri Ekle
                    </button>
                  </div>

                  {customerMode === "SELECT" ? (
                    <div className="animate-fade-in">
                      <label className="text-xs font-bold text-slate-600 block mb-2 ">Kayıtlı Müşteri</label>
                      <select
                        className="field w-full"
                        value={selectedCustomerId}
                        onChange={(e) => setSelectedCustomerId(e.target.value)}
                      >
                        <option value="">Seçiniz...</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>{c.fullName} ({c.phone})</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid gap-4 animate-fade-in">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Ad Soyad *</label>
                          <input className="field w-full" placeholder="Müşteri ad soyad" value={newCustName} onChange={(e) => setNewCustName(e.target.value)} />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Telefon *</label>
                          <input className="field w-full" placeholder="Örn: 5554443322" value={newCustPhone} onChange={(e) => setNewCustPhone(e.target.value)} />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">E-posta</label>
                        <input className="field w-full" placeholder="E-posta adresi (opsiyonel)" value={newCustEmail} onChange={(e) => setNewCustEmail(e.target.value)} />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Müşteri Notu</label>
                        <textarea className="field w-full min-h-[75px]" placeholder="Müşteri hakkında özel notlar..." value={newCustNotes} onChange={(e) => setNewCustNotes(e.target.value)} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: DEVICE */}
              {wizardStep === 2 && (
                <div className="grid gap-5">
                  <div className="flex gap-3 bg-slate-100/80 p-1 rounded-xl border border-slate-200/50">
                    <button
                      type="button"
                      onClick={() => setDeviceMode("SELECT")}
                      className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                        deviceMode === "SELECT" 
                          ? "bg-white text-slate-900 shadow-sm border border-slate-200/30" 
                          : "text-slate-600 hover:text-slate-800"
                      }`}
                      disabled={customerMode === "CREATE"}
                    >
                      Kayıtlı Cihaz Seç ({selectedCustomerDevices.length} adet)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeviceMode("CREATE")}
                      className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                        deviceMode === "CREATE" 
                          ? "bg-white text-slate-900 shadow-sm border border-slate-200/30" 
                          : "text-slate-600 hover:text-slate-800"
                      }`}
                    >
                      Yeni Cihaz Tanımla
                    </button>
                  </div>

                  {deviceMode === "SELECT" && customerMode === "SELECT" ? (
                    <div className="animate-fade-in">
                      <label className="text-xs font-bold text-slate-600 block mb-2 ">Cihaz Seçimi</label>
                      {selectedCustomerDevices.length === 0 ? (
                        <div className="empty-box m-0 p-6">
                          Müşteriye ait cihaz bulunamadı. Lütfen &quot;Yeni Cihaz Tanımla&quot; sekmesine geçin.
                        </div>
                      ) : (
                        <select
                          className="field w-full"
                          value={selectedDeviceId}
                          onChange={(e) => setSelectedDeviceId(e.target.value)}
                        >
                          <option value="">Seçiniz...</option>
                          {selectedCustomerDevices.map((d) => (
                            <option key={d.id} value={d.id}>{d.brand} {d.model} ({d.storage || "Bilinmiyor"} - IMEI: {d.imei || "Bilinmiyor"})</option>
                          ))}
                        </select>
                      )}
                    </div>
                  ) : (
                    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 animate-fade-in">
                      {availableModels.length > 0 && (
                        <div className="sm:col-span-2">
                          <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Hızlı Model Seçimi (Kayıtlı Listeden)</label>
                          <select
                            className="field w-full"
                            value=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val) {
                                const [brand, model] = val.split("|||");
                                setNewDevBrand(brand);
                                setNewDevModel(model);
                              }
                            }}
                          >
                            <option value="">-- Model Seçin (Otomatik Doldur) --</option>
                            {availableModels.map((m, idx) => (
                              <option key={idx} value={`${m.brand}|||${m.model}`}>
                                {m.brand} - {m.model}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Marka *</label>
                        <input className="field w-full" placeholder="Örn: Apple" value={newDevBrand} onChange={(e) => setNewDevBrand(e.target.value)} />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Model *</label>
                        <input className="field w-full" placeholder="Örn: iPhone 14 Pro" value={newDevModel} onChange={(e) => setNewDevModel(e.target.value)} />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Kapasite *</label>
                        <select className="field w-full" value={newDevStorage} onChange={(e) => setNewDevStorage(e.target.value)}>
                          <option value="64GB">64GB</option>
                          <option value="128GB">128GB</option>
                          <option value="256GB">256GB</option>
                          <option value="512GB">512GB</option>
                          <option value="1TB">1TB</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">IMEI (Opsiyonel)</label>
                        <input className="field w-full" placeholder="15 haneli numara" maxLength={16} value={newDevImei} onChange={(e) => setNewDevImei(e.target.value)} />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Renk (Hızlı Seçim)</label>
                        <select
                          className="field w-full"
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val) setNewDevColor(val);
                          }}
                        >
                          <option value="">-- Renk Seçin --</option>
                          <option value="Uzay Grisi / Siyah">Uzay Grisi / Siyah</option>
                          <option value="Gümüş / Beyaz">Gümüş / Beyaz</option>
                          <option value="Altın">Altın</option>
                          <option value="Grafit">Grafit</option>
                          <option value="Gece Yarısı">Gece Yarısı</option>
                          <option value="Mavi">Mavi</option>
                          <option value="Yeşil">Yeşil</option>
                          <option value="Kırmızı">Kırmızı</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Renk Detayı</label>
                        <input className="field w-full" placeholder="Örn: Grafit" value={newDevColor} onChange={(e) => setNewDevColor(e.target.value)} />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Kozmetik Durumu (Hızlı Seçim)</label>
                        <select
                          className="field w-full"
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val) setNewDevCondNote(val);
                          }}
                        >
                          <option value="">-- Durum Seçin --</option>
                          <option value="Temiz">Temiz</option>
                          <option value="Ekranda Kılcal Çizikler">Ekranda Kılcal Çizikler</option>
                          <option value="Derin Çizikler Var">Derin Çizikler Var</option>
                          <option value="Ekran Kırık / Çatlak">Ekran Kırık / Çatlak</option>
                          <option value="Arka Cam Kırık">Arka Cam Kırık</option>
                          <option value="Kasa Ezik ve Çizik">Kasa Ezik ve Çizik</option>
                          <option value="Sıvı Temaslı Cihaz">Sıvı Temaslı Cihaz</option>
                          <option value="Açılmıyor / Tepki Yok">Açılmıyor / Tepki Yok</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Kozmetik Detayı / Notu</label>
                        <input className="field w-full" placeholder="Örn: Temiz, Ekran Çizik" value={newDevCondNote} onChange={(e) => setNewDevCondNote(e.target.value)} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: PRE-CHECK CHECKLIST & SERVICE DETAILS */}
              {wizardStep === 3 && (
                <div className="grid gap-6 animate-fade-in">
                  <div>
                    <h4 className="m-0 mb-2 text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <svg className="h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.375c1.08 0 1.958-.87 1.958-1.958a1.958 1.958 0 00-1.958-1.958H9V15zM9 15v-4.5m0 0h3.75M15 9h.008v.008H15V9z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 3.75H6.75A2.25 2.25 0 004.5 6v13.5A2.25 2.25 0 006.75 21.75h10.5A2.25 2.25 0 0019.5 19.5V6a2.25 2.25 0 00-2.25-2.25H15m-6 0a1.5 1.5 0 011.5-1.5h3a1.5 1.5 0 011.5 1.5m-6 0a1.5 1.5 0 001.5 1.5h3a1.5 1.5 0 001.5-1.5m0 0h1.5" />
                      </svg>
                      Cihaz Ön Kontrol Listesi
                    </h4>
                    <p className="m-0 mb-4 text-slate-500 text-xs md:text-xs">Cihaz dükkana teslim edilirken parçaların durumunu işaretleyin. Bu çıktı fişe yansıyacaktır.</p>
                    <PhoneVisualExpertise value={checklist} onChange={setChecklist} />
                    
                    <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 mt-4 bg-slate-50 p-4 rounded-xl border border-slate-200/60">
                      {CHECKLIST_KEYS.map((ck) => {
                        const currentVal = checklist[ck.key];
                        return (
                          <div key={ck.key} className="flex justify-between items-center py-1.5 px-3 border border-slate-200/50 bg-white rounded-lg shadow-2xs">
                            <span className="text-xs font-semibold text-slate-700">{ck.label}</span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => setChecklist(prev => ({ ...prev, [ck.key]: "OK" }))}
                                className={`border-0 rounded-md w-7 h-6 cursor-pointer text-xs font-bold transition-colors ${
                                  currentVal === "OK" ? "bg-emerald-600 text-white shadow-sm" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                                }`}
                                title="Çalışıyor"
                              >
                                ✓
                              </button>
                              <button
                                type="button"
                                onClick={() => setChecklist(prev => ({ ...prev, [ck.key]: "BAD" }))}
                                className={`border-0 rounded-md w-7 h-6 cursor-pointer text-xs font-bold transition-colors ${
                                  currentVal === "BAD" ? "bg-rose-500 text-white shadow-sm" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                                }`}
                                title="Sorunlu"
                              >
                                &times;
                              </button>
                              <button
                                type="button"
                                onClick={() => setChecklist(prev => ({ ...prev, [ck.key]: "NA" }))}
                                className={`border-0 rounded-md w-7 h-6 cursor-pointer text-xs font-bold transition-colors ${
                                  currentVal === "NA" ? "bg-slate-500 text-white shadow-sm" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                                }`}
                                title="Seçilmedi"
                              >
                                ?
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-5">
                    <h4 className="m-0 mb-3 text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <svg className="h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Arıza & Fiyat Detayları
                    </h4>
                    <div className="grid gap-4">
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Arıza Açıklaması / Talep Edilen İşlem *</label>
                        <div className="flex gap-2">
                          <input className="field w-full" placeholder="Örn: Ekran kırık, batarya şişmiş, değişecek" value={issueDescription} onChange={(e) => setIssueDescription(e.target.value)} />
                          <button
                            type="button"
                            onClick={handleAiRecommendation}
                            disabled={aiLoading || !issueDescription}
                            className="primary-btn shrink-0 flex items-center gap-1.5 text-white font-medium hover:shadow-lg transition-all duration-300 disabled:opacity-50 disabled:pointer-events-none px-4 py-2 text-xs md:text-sm cursor-pointer"
                          >
                            {aiLoading ? (
                              "Analiz..."
                            ) : (
                              <>
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z" />
                                </svg>
                                AI Asistanı
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {aiResult && (
                        <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 text-blue-900 shadow-sm relative overflow-hidden animate-fade-in">
                          {/* Background decoration */}
                          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-400/10 rounded-full blur-xl pointer-events-none" />
                          <div className="flex items-center justify-between font-bold text-xs md:text-sm text-blue-800 mb-2 border-b border-blue-100 pb-1.5">
                            <span className="flex items-center gap-1.5">
                              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z" />
                              </svg>
                              Yapay Zeka Teşhisi ve Fiyatlandırma
                            </span>
                            <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full flex items-center gap-1 tabular-nums">
                              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              {aiResult.predictedTime}
                            </span>
                          </div>
                          <p className="text-xs md:text-sm text-blue-700 leading-relaxed m-0 mb-3">{aiResult.reasoning}</p>
                          <div className="text-xs text-blue-800 font-semibold bg-white/80 border border-blue-100/50 rounded-lg p-2.5">
                            <strong className="text-blue-900">Önerilen Parçalar:</strong>{" "}
                            <span className="text-blue-700 font-normal">{aiResult.possibleParts.join(", ") || "Yok"}</span>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Tahmini İşçilik Bedeli (TL)</label>
                          <input type="number" min={0} className="field w-full" value={laborCost} onChange={(e) => setLaborCost(e.target.value)} />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Tahmini Parça Bedeli (TL)</label>
                          <input type="number" min={0} className="field w-full" value={partCost} onChange={(e) => setPartCost(e.target.value)} />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center border-t border-slate-200 pt-4 mt-2">
                        <div className="text-base md:text-lg font-bold text-slate-900">
                          Öngörülen Toplam: <span className="text-blue-700">{(Number(laborCost) + Number(partCost)).toLocaleString("tr-TR")} TL</span>
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Cihaz Giriş Durumu</label>
                          <select className="field w-full" value={initialStatus} onChange={(e) => setInitialStatus(e.target.value as any)}>
                            <option value="RECEIVED">Teslim Alındı</option>
                            <option value="IN_PROGRESS">Onarımda</option>
                            <option value="WAITING_PART">Parça Bekliyor</option>
                            <option value="READY">Hazır</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="px-6 py-4 border-t border-slate-200 flex justify-between bg-slate-50/50 gap-3">
              {wizardStep > 1 ? (
                <button type="button" className="plain-btn" onClick={() => setWizardStep(prev => prev - 1)}>
                  Geri
                </button>
              ) : (
                <button type="button" className="plain-btn" onClick={() => setIsNewModalOpen(false)}>
                  Vazgeç
                </button>
              )}

              {wizardStep < 3 ? (
                <button
                  type="button"
                  className="primary-btn px-5 py-2 cursor-pointer ml-auto"
                  onClick={() => {
                    // Quick validation before step transition
                    if (wizardStep === 1 && customerMode === "SELECT" && !selectedCustomerId) {
                      toast.warning("Lütfen müşteri seçimi yapın.");
                      return;
                    }
                    if (wizardStep === 1 && customerMode === "CREATE" && (!newCustName || !newCustPhone)) {
                      toast.warning("Lütfen ad soyad ve telefon doldurun.");
                      return;
                    }
                    if (wizardStep === 2 && deviceMode === "SELECT" && !selectedDeviceId) {
                      toast.warning("Lütfen cihaz seçimi yapın.");
                      return;
                    }
                    if (wizardStep === 2 && deviceMode === "CREATE" && (!newDevBrand || !newDevModel)) {
                      toast.warning("Lütfen cihaz marka ve model doldurun.");
                      return;
                    }

                    // Pre-fill fields for creation if using select modes to avoid blank submissions
                    setWizardStep(prev => prev + 1);
                  }}
                >
                  Devam et
                </button>
              ) : (
                <button type="button" className="primary-btn px-6 py-2 cursor-pointer ml-auto" onClick={handleCreateRepair} disabled={loading}>
                  {loading ? "Kaydediliyor..." : "Arıza Kaydını Aç"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. REPAIR DETAIL & STATUS ACTION MODAL */}
      {isDetailModalOpen && selectedRepair && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 p-3 animate-fade-in sm:p-4">
          <div className="flex h-full w-full items-center justify-center">
            <div className="panel flex w-full max-w-5xl max-h-[calc(100vh-1.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-0 shadow-2xl sm:max-h-[calc(100vh-2rem)]">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
              <div>
                <h3 className="m-0 text-lg font-bold text-slate-900">Servis Kaydı Detayları</h3>
                <p className="m-0 text-slate-500 text-xs mt-0.5 tabular-nums">Kayıt No: #{getNumericServiceNo(selectedRepair)}</p>
              </div>
              <button
                onClick={() => setIsDetailModalOpen(false)}
                className="text-slate-500 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors w-8 h-8 rounded-full flex items-center justify-center text-xl font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto bg-white p-4 md:p-6 flex flex-col gap-6">
              {/* Row 1: Customer & Device Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="panel p-4 bg-slate-50/80 border-slate-200/60 shadow-xs hover:border-slate-200">
                  <h4 className="m-0 mb-2 text-xs font-bold text-slate-600 ">Müşteri Bilgileri</h4>
                  <div className="font-bold text-sm text-slate-900">{selectedRepair.device.customer.fullName}</div>
                  <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5 tabular-nums">
                    <svg className="h-3.5 w-3.5 shrink-0 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                    </svg>
                    {selectedRepair.device.customer.phone}
                  </div>
                  {selectedRepair.device.customer.email && (
                    <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
                      <svg className="h-3.5 w-3.5 shrink-0 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                      </svg>
                      {selectedRepair.device.customer.email}
                    </div>
                  )}
                </div>

                <div className="panel p-4 bg-slate-50/80 border-slate-200/60 shadow-xs hover:border-slate-200">
                  <h4 className="m-0 mb-2 text-xs font-bold text-slate-600 ">Cihaz Bilgileri</h4>
                  <div className="font-bold text-sm text-slate-900">{selectedRepair.device.brand} {selectedRepair.device.model} {selectedRepair.device.storage || ""}</div>
                  <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                    <svg className="h-3.5 w-3.5 shrink-0 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" />
                    </svg>
                    IMEI: <span className="tabular-nums">{selectedRepair.device.imei || "-"}</span>
                  </div>
                  {selectedRepair.device.color && (
                    <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
                      <svg className="h-3.5 w-3.5 shrink-0 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.098 19.902a3.75 3.75 0 005.304 0l6.401-6.402M6.75 21A3.75 3.75 0 013 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 003.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.44-.439 1.152-.439 1.591 0l3.712 3.712c.44.44.44 1.152 0 1.591l-2.88 2.88M6.75 17.25h.008v.008H6.75v-.008z" />
                      </svg>
                      Renk: {selectedRepair.device.color}
                    </div>
                  )}
                </div>
              </div>

              {/* Row 2: Condition Pre-Check Results */}
              <div>
                <h4 className="m-0 mb-3 text-xs font-bold text-slate-900 ">Ön Kontrol Durumu</h4>
                <PhoneVisualExpertise value={editChecklist} onChange={setEditChecklist} />
                
                <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 bg-slate-50 p-4 rounded-xl border border-slate-200/60">
                  {CHECKLIST_KEYS.map((ck) => {
                    const state = editChecklist[ck.key] || "NA";
                    return (
                      <div key={ck.key} className="flex justify-between items-center py-1.5 px-3 border border-slate-200/50 bg-white rounded-lg shadow-2xs">
                        <span className="text-xs font-semibold text-slate-700">{ck.label}</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setEditChecklist(prev => ({ ...prev, [ck.key]: "OK" }))}
                            className={`border-0 rounded-md w-7 h-6 cursor-pointer text-xs font-bold transition-colors ${
                              state === "OK" ? "bg-emerald-600 text-white shadow-sm" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                            }`}
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditChecklist(prev => ({ ...prev, [ck.key]: "BAD" }))}
                            className={`border-0 rounded-md w-7 h-6 cursor-pointer text-xs font-bold transition-colors ${
                              state === "BAD" ? "bg-rose-500 text-white shadow-sm" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                            }`}
                          >
                            &times;
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditChecklist(prev => ({ ...prev, [ck.key]: "NA" }))}
                            className={`border-0 rounded-md w-7 h-6 cursor-pointer text-xs font-bold transition-colors ${
                              state === "NA" ? "bg-slate-500 text-white shadow-sm" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                            }`}
                          >
                            ?
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Row 3: Repair Edit Form fields */}
              <div>
                <h4 className="m-0 mb-3 text-xs font-bold text-slate-900 ">Servis Kaydı Güncelle</h4>
                <div className="grid gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Müşteri Şikayeti / Arıza Tanımı</label>
                    <input className="field w-full" value={editIssue} onChange={(e) => setEditIssue(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Teknisyen Teşhis ve Kozmetik Notları</label>
                    <textarea className="field w-full min-h-[70px]" value={editCustomNote} onChange={(e) => setEditCustomNote(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-600 block mb-1.5 ">İşçilik Bedeli (TL)</label>
                      <input type="number" min={0} className="field w-full" value={editLabor} onChange={(e) => setEditLabor(e.target.value)} />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Yedek Parça Bedeli (TL)</label>
                      <input type="number" min={0} className="field w-full" value={editPart} onChange={(e) => setEditPart(e.target.value)} />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Güncel Durum</label>
                      <select
                        className="field w-full font-bold"
                        value={editStatus}
                        disabled={selectedRepair?.status === "DELIVERED" || selectedRepair?.status === "CANCELED"}
                        onChange={(e) => {
                          const newStatus = e.target.value as any;
                          setEditStatus(newStatus);
                          if (newStatus === "DELIVERED" && banks.length > 0 && !editBankAccountId) {
                            setEditBankAccountId(banks[0].id);
                          }
                        }}
                      >
                        <option value="RECEIVED">Teslim Alındı</option>
                        <option value="IN_PROGRESS">Onarımda</option>
                        <option value="WAITING_PART">Parça Bekliyor</option>
                        <option value="READY">Hazır (Tamamlandı)</option>
                        <option value="DELIVERED">Müşteriye Teslim Edildi</option>
                        <option value="CANCELED">İptal Edildi</option>
                      </select>
                      {(selectedRepair?.status === "DELIVERED" || selectedRepair?.status === "CANCELED") && (
                        <p className="text-xs text-slate-500 mt-1">
                          Teslim edilmiş/iptal edilmiş kayıtların durumu, oluşturulan fatura ve kasa hareketi nedeniyle değiştirilemez.
                        </p>
                      )}
                    </div>
                  </div>

                  {editStatus === "DELIVERED" && selectedRepair?.status !== "DELIVERED" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-blue-200/50 bg-blue-50/20 p-4.5 rounded-xl animate-fade-in col-span-full">
                      <div>
                        <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Ödeme Yöntemi</label>
                        <select 
                          className="field w-full bg-white font-bold" 
                          value={editPaymentMethod} 
                          onChange={(e) => setEditPaymentMethod(e.target.value as any)}
                        >
                          <option value="CASH">Nakit</option>
                          <option value="CREDIT_CARD">Kredi Kartı</option>
                          <option value="ON_ACCOUNT">Cari Hesap (Veresiye)</option>
                        </select>
                      </div>
                      
                      {(editPaymentMethod === "CASH" || editPaymentMethod === "CREDIT_CARD") && (
                        <div>
                          <label className="text-xs font-bold text-slate-600 block mb-1.5 ">Kasa / Banka Hesabı</label>
                          <select 
                            className="field w-full bg-white font-bold" 
                            value={editBankAccountId} 
                            onChange={(e) => setEditBankAccountId(e.target.value)}
                          >
                            {banks.map((b) => (
                              <option key={b.id} value={b.id}>{b.balance == null ? b.name : `${b.name} (${Number(b.balance).toLocaleString("tr-TR")} TL)`}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="text-sm md:text-base font-bold mt-2 flex justify-between items-center border-t border-slate-200 pt-4">
                    <span>Toplam Hizmet Bedeli: <span className="text-blue-700">{(Number(editLabor) + Number(editPart)).toLocaleString("tr-TR")} TL</span></span>
                  </div>
                </div>
              </div>

              {/* Row 4: Action Tools (Print & Notification Hooks) */}
              <div className="border-t border-dashed border-slate-200 pt-4">
                <h4 className="m-0 mb-3 text-xs font-bold text-slate-600 ">Hızlı İşlemler</h4>
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={() => printKabulFisi(selectedRepair)}
                    className="primary-btn bg-slate-600 hover:bg-slate-700 text-white text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 py-2.5 px-4 flex-1 min-w-[150px] cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.617 0-1.11-.5-1.12-1.129L6.34 18m11.32 0a3 3 0 000-6a3 3 0 00-11.32 0M16.5 6V4.5A1.5 1.5 0 0015 3H9a1.5 1.5 0 00-1.5 1.5V6m9 0H6" />
                    </svg>
                    Kabul Fişi Yazdır (80mm)
                  </button>

                  <button
                    onClick={() => printTeslimFisi(selectedRepair)}
                    className="primary-btn bg-slate-700 hover:bg-slate-800 text-white text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 py-2.5 px-4 flex-1 min-w-[150px] cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                    disabled={editStatus !== "DELIVERED" && selectedRepair.status !== "DELIVERED"}
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Teslim Fişi Yazdır (80mm)
                  </button>

                  <button
                    onClick={() => sendWhatsAppNotification(selectedRepair)}
                    className="primary-btn bg-emerald-600 hover:bg-emerald-700 text-white text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 py-2.5 px-4 flex-[1.2] min-w-[180px] cursor-pointer border-0"
                  >
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M17.472 14.382c-.022-.08-.103-.128-.352-.253-.25-.125-1.478-.73-1.705-.813-.228-.083-.393-.128-.559.127-.166.255-.641.81-.786.975-.145.166-.29.185-.54.06-.25-.125-1.048-.385-1.996-1.23-.737-.657-1.235-1.47-1.38-1.725-.144-.255-.015-.393.11-.517.113-.112.25-.29.375-.435.125-.145.166-.25.25-.417.083-.166.042-.31-.02-.435-.062-.125-.56-1.348-.767-1.85-.203-.491-.408-.423-.559-.43-.145-.008-.313-.01-.482-.01-.17 0-.445.064-.679.314-.234.25-.893.874-.893 2.132 0 1.258.916 2.474 1.043 2.643.127.17 1.8 2.748 4.36 3.856.61.264 1.085.422 1.458.54.613.195 1.17.168 1.61.102.49-.074 1.477-.604 1.684-1.19.207-.585.207-1.085.145-1.19m-5.466 7.42h-.008c-2.277 0-4.516-.612-6.47-1.767L3.5 21.048l1.398-5.105c-1.265-2.19-1.93-4.707-1.93-7.29 0-7.854 6.39-14.24 14.246-14.24 3.803 0 7.377 1.48 10.063 4.167A14.16 14.16 0 0124 8.65c0 7.855-6.39 14.242-14.243 14.242" />
                    </svg>
                    WhatsApp ile Bildir
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-slate-200 bg-slate-50/80 px-4 py-3 md:px-6 md:py-4 flex justify-end gap-2">
              <button
                className="plain-btn"
                onClick={() => setIsDetailModalOpen(false)}
              >
                Kapat
              </button>
              <button
                className="primary-btn px-5 py-2 cursor-pointer"
                onClick={handleUpdateRepair}
                disabled={savingEdit}
              >
                {savingEdit ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
      {confirmDialog}
    </section>
  );
}
