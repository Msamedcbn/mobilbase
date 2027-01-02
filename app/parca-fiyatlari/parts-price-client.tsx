"use client";

import { useState, useMemo, useEffect } from "react";
import { toast } from "sonner";

interface PriceRecord {
  category?: string;
  model: string;
  originalName: string;
  originalPrice: string;
  equivalentName: string;
  equivalentPrice: string;
  revisionName: string;
  revisionPrice: string;
}
interface ManagedPartRecord {
  id: string;
  brand: "iPhone" | "Android" | "iPad" | "MacBook";
  model: string;
  category: string;
  type: "original" | "equivalent" | "revision";
  partName: string;
  price: string;
}

interface GroupedOption {
  type: "original" | "equivalent" | "revision";
  name: string;
  price: string;
}

interface GroupedCategory {
  category: string;
  options: GroupedOption[];
}

interface GroupedModel {
  model: string;
  brand: "iPhone" | "iPad" | "MacBook" | "Android";
  categories: GroupedCategory[];
}


const fullModel = (r: Pick<ManagedPartRecord, "brand" | "model">) =>
  r.brand === "Android" || r.model.toUpperCase().includes(r.brand.toUpperCase()) ? r.model : `${r.brand} ${r.model}`;
const modelKey = (model: string) => model.trim().toUpperCase().replace(/İ/g, "I");

const BRAND_WORDS: Record<string, string> = { iphone: "iPhone", ipad: "iPad", macbook: "MacBook", id: "ID", trudep: "TrueDepth", lcd: "LCD", oled: "OLED", se: "SE", xr: "XR", xs: "XS", fe: "FE", usb: "USB" };

/** Listedeki büyük harfli adları okunur yazar: "İPHONE 13 PRO" → "iPhone 13 Pro". */
function readable(text: string) {
  return text
    .split(/\s+/)
    .map((word) => {
      if (word !== word.toLocaleUpperCase("tr-TR") && word !== word.toUpperCase()) return word;
      const known = BRAND_WORDS[word.toLocaleLowerCase("tr-TR").replace(/ı/g, "i")];
      if (known) return known;
      if (/\d/.test(word) || word.length < 2) return word;
      return word[0] + word.slice(1).toLocaleLowerCase("tr-TR");
    })
    .join(" ");
}

export function PartsPriceClient({ initialData }: { initialData: PriceRecord[] }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [shown, setShown] = useState(12);
  const [selectedTab, setSelectedTab] = useState<"Tümü" | "iPhone" | "Android" | "iPad" | "MacBook">("Tümü");
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [customers, setCustomers] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);

  // Modal states
  const [selectedModel, setSelectedModel] = useState<GroupedModel | null>(null);
  const [customerMode, setCustomerMode] = useState<"SELECT" | "CREATE">("SELECT");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedDeviceId, setSelectedDeviceId] = useState("");

  // Multiple repairs state
  interface SelectedRepairItem {
    id: string;
    category: string;
    optionName: string;
    partCost: number;
    laborCost: number;
  }
  const [selectedRepairsList, setSelectedRepairsList] = useState<SelectedRepairItem[]>([]);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustEmail, setNewCustEmail] = useState("");

  const [selectedCategoryName, setSelectedCategoryName] = useState("");
  const [selectedOptionIndex, setSelectedOptionIndex] = useState<number>(0);

  const [newDevStorage, setNewDevStorage] = useState("128GB");
  const [newDevImei, setNewDevImei] = useState("");
  const [newDevColor, setNewDevColor] = useState("");
  const [newDevCondNote, setNewDevCondNote] = useState("");

  const [laborCost, setLaborCost] = useState("250"); // Default labor cost
  const [partCost, setPartCost] = useState("0");
  const [issueDescription, setIssueDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [managedParts, setManagedParts] = useState<ManagedPartRecord[]>([]);
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [manageBrand, setManageBrand] = useState<ManagedPartRecord["brand"]>("iPhone");
  const [manageModel, setManageModel] = useState("");
  const [manageCategory, setManageCategory] = useState("");
  const [manageType, setManageType] = useState<ManagedPartRecord["type"]>("original");
  const [managePartName, setManagePartName] = useState("");
  const [managePrice, setManagePrice] = useState("");
  const [manageSaving, setManageSaving] = useState(false);


  // Fetch customers and devices on load
  useEffect(() => {
    async function loadData() {
      try {
        const res = await fetch("/api/customers");
        const json = await res.json();
        if (res.ok && json.data) {
          setCustomers(json.data);
        } else if (Array.isArray(json)) {
          setCustomers(json);
        }
      } catch (err) {
        console.error("Müşteri listesi çekilirken hata oluştu:", err);
      }

      try {
        const res = await fetch("/api/devices");
        const json = await res.json();
        if (res.ok && json.data) {
          setDevices(json.data);
        } else if (Array.isArray(json)) {
          setDevices(json);
        }
      } catch (err) {
        console.error("Cihaz listesi çekilirken hata oluştu:", err);
      }
    }
    loadData();
  }, []);

  useEffect(() => {
    async function loadManagedParts() {
      try {
        const res = await fetch("/api/repair-price-items");
        const json = await res.json();
        if (res.ok) {
          const rows = Array.isArray(json?.data) ? json.data : [];
          setManagedParts(
            rows.map((row: any) => ({
              id: row.id,
              brand: row.brand,
              model: row.model,
              category: row.category,
              type: row.partType,
              partName: row.partName,
              price: String(Number(row.price || 0)),
            })),
          );
        }
      } catch {
        toast.error("Parça fiyat kayıtları yüklenemedi.");
      }
    }
    void loadManagedParts();
  }, []);

  // Filter devices belonging to the selected customer
  const customerDevices = useMemo(() => {
    if (!selectedCustomerId || selectedCustomerId === "new") return [];
    return devices.filter((d) => d.customerId === selectedCustomerId);
  }, [devices, selectedCustomerId]);

  // Helper: brand classification & name cleaning
  const detectBrand = (model: string): { brand: "iPhone" | "iPad" | "MacBook" | "Android"; cleanModel: string } => {
    const m = model.trim();
    const upper = m.toUpperCase();
    if (upper.includes("İPHONE") || upper.includes("IPHONE")) {
      return { brand: "iPhone", cleanModel: m };
    }
    if (upper.includes("İPAD") || upper.includes("IPAD")) {
      return { brand: "iPad", cleanModel: m };
    }
    if (upper.includes("MACBOOK")) {
      return { brand: "MacBook", cleanModel: m };
    }
    // Default fallback to Android if it's Samsung, Xiaomi, or otherwise
    return { brand: "Android", cleanModel: m };
  };

  // Helper: group repair label from a row
  const getCategoryFromRow = (row: PriceRecord): string => {
    const checkStr = `${row.category ?? ""} ${row.originalName} ${row.equivalentName} ${row.revisionName}`.toLocaleUpperCase("tr-TR");
    if (checkStr.includes("BATARYA")) return "BATARYA DEĞİŞİMİ";
    if (checkStr.includes("EKRAN")) return "EKRAN DEĞİŞİMİ";
    if (checkStr.includes("FACE ID") || checkStr.includes("TRUDEP")) return "FACE ID TRUDEP DEĞİŞİMİ";
    if (checkStr.includes("ARKA CAM")) return "ARKA CAM DEĞİŞİMİ";
    if (checkStr.includes("ARKA KAMERA") || checkStr.includes("ÖN KAMERA") || checkStr.includes("KAMERA")) return "ARKA KAMERA DEĞİŞİMİ";
    if (checkStr.includes("DİĞER")) return "DİĞER HASAR ONARIMLARI";

    const first = [row.category, row.originalName, row.equivalentName, row.revisionName].find(Boolean) || "";
    if (first) {
      return first.replace(/ORJİNAL|MUADİL|REVİZE/gi, "").trim().toUpperCase();
    }
    return "DİĞER ONARIMLAR";
  };

  // Helper: clean numeric price string
  const cleanNumericPrice = (priceStr: string): string => {
    if (!priceStr) return "0";
    const cleaned = priceStr.replace(/[^0-9]/g, "");
    return cleaned || "0";
  };

  const effectiveData = useMemo<PriceRecord[]>(() => {
    const dynamicRows = managedParts.map((r) => ({
      model: fullModel(r),
      category: r.category,
      originalName: r.type === "original" ? r.partName : "SUNULMUYOR",
      originalPrice: r.type === "original" ? r.price : "",
      equivalentName: r.type === "equivalent" ? r.partName : "SUNULMUYOR",
      equivalentPrice: r.type === "equivalent" ? r.price : "",
      revisionName: r.type === "revision" ? r.partName : "SUNULMUYOR",
      revisionPrice: r.type === "revision" ? r.price : "",
    }));
    return [...initialData, ...dynamicRows];
  }, [initialData, managedParts]);

  // Group raw rows into structured models
  const groupedModels = useMemo(() => {
    const modelMap: Record<string, GroupedModel> = {};

    effectiveData.forEach((row) => {
      const rawModel = row.model.trim();
      if (!rawModel) return;

      // "İPHONE 13" ile "iPhone 13" aynı kartta toplansın.
      const key = modelKey(rawModel);
      if (!modelMap[key]) {
        modelMap[key] = { model: rawModel, brand: detectBrand(rawModel).brand, categories: [] };
      }

      const modelGroup = modelMap[key];
      const categoryName = getCategoryFromRow(row);

      const options: GroupedOption[] = [];
      if (row.originalName && !row.originalName.toUpperCase().includes("SUNULMUYOR")) {
        options.push({
          type: "original",
          name: row.originalName.trim(),
          price: row.originalPrice.trim(),
        });
      }
      if (row.equivalentName && !row.equivalentName.toUpperCase().includes("SUNULMUYOR")) {
        options.push({
          type: "equivalent",
          name: row.equivalentName.trim(),
          price: row.equivalentPrice.trim(),
        });
      }
      if (row.revisionName && !row.revisionName.toUpperCase().includes("SUNULMUYOR")) {
        options.push({
          type: "revision",
          name: row.revisionName.trim(),
          price: row.revisionPrice.trim(),
        });
      }

      if (options.length > 0) {
        let catGroup = modelGroup.categories.find((c) => c.category === categoryName);
        if (!catGroup) {
          catGroup = { category: categoryName, options: [] };
          modelGroup.categories.push(catGroup);
        }
        options.forEach((opt) => {
          if (!catGroup!.options.some((existing) => existing.name === opt.name)) {
            catGroup!.options.push(opt);
          }
        });
      }
    });

    return Object.values(modelMap);
  }, [effectiveData]);

  // Filtered models by search and tab
  const filteredModels = useMemo(() => {
    return groupedModels.filter((m) => {
      // 1. Tab filter
      if (selectedTab !== "Tümü" && m.brand !== selectedTab) {
        return false;
      }

      // 2. Search query filter
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      if (m.model.toLowerCase().includes(term)) return true;

      return m.categories.some((cat) => {
        if (cat.category.toLowerCase().includes(term)) return true;
        return cat.options.some((opt) => opt.name.toLowerCase().includes(term));
      });
    });
  }, [groupedModels, selectedTab, searchTerm]);

  // Accordion toggle
  const toggleAccordion = (model: string, category: string) => {
    const key = `${model}-${category}`;
    setExpandedKeys((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Open modal handler
  const handleOpenModal = (modelGroup: GroupedModel) => {
    setSelectedModel(modelGroup);
    setCustomerMode("SELECT");
    setSelectedCustomerId("");
    setSelectedDeviceId("");
    setNewCustName("");
    setNewCustPhone("");
    setNewCustEmail("");
    setNewDevStorage("128GB");
    setNewDevImei("");
    setNewDevColor("");
    setNewDevCondNote("");

    // Prefill first available category and option
    if (modelGroup.categories.length > 0) {
      const firstCat = modelGroup.categories[0];
      setSelectedCategoryName(firstCat.category);
      if (firstCat.options.length > 0) {
        const firstOpt = firstCat.options[0];
        setSelectedOptionIndex(0);
        const cost = Number(cleanNumericPrice(firstOpt.price));
        const initialItem: SelectedRepairItem = {
          id: Math.random().toString(36).substring(7),
          category: firstCat.category,
          optionName: firstOpt.name,
          partCost: cost,
          laborCost: 250,
        };
        setSelectedRepairsList([initialItem]);
        setPartCost(String(cost));
        setLaborCost("250");
        setIssueDescription(`${modelGroup.model} ${firstOpt.name}`);
      } else {
        setSelectedOptionIndex(0);
        setSelectedRepairsList([]);
        setPartCost("0");
        setLaborCost("250");
        setIssueDescription(`${modelGroup.model} Teknik Servis Onarımı`);
      }
    } else {
      setSelectedCategoryName("");
      setSelectedOptionIndex(0);
      setSelectedRepairsList([]);
      setPartCost("0");
      setLaborCost("250");
      setIssueDescription(`${modelGroup.model} Teknik Servis Onarımı`);
    }
  };

  // Recalculate totals helper
  const recalculateTotals = (list: SelectedRepairItem[]) => {
    if (list.length === 0) {
      setIssueDescription("");
      setPartCost("0");
      setLaborCost("0");
      return;
    }
    const desc = list.map((item) => `${selectedModel?.model} ${item.optionName}`).join(" + ");
    setIssueDescription(desc);

    const totalPart = list.reduce((sum, item) => sum + item.partCost, 0);
    setPartCost(String(totalPart));

    const totalLabor = list.reduce((sum, item) => sum + item.laborCost, 0);
    setLaborCost(String(totalLabor));
  };

  // Add repair to selected list
  const handleAddRepair = () => {
    if (!selectedCategoryName || !selectedModel) return;
    const catObj = selectedModel.categories.find((c) => c.category === selectedCategoryName);
    const opt = catObj?.options[selectedOptionIndex];
    if (!opt) return;

    if (selectedRepairsList.some((item) => item.category === selectedCategoryName && item.optionName === opt.name)) {
      toast.warning("Bu arıza zaten eklenmiş.");
      return;
    }

    const cost = Number(cleanNumericPrice(opt.price));
    const newItem: SelectedRepairItem = {
      id: Math.random().toString(36).substring(7),
      category: selectedCategoryName,
      optionName: opt.name,
      partCost: cost,
      laborCost: 250,
    };

    const updatedList = [...selectedRepairsList, newItem];
    setSelectedRepairsList(updatedList);
    recalculateTotals(updatedList);
    toast.success("Arıza listeye eklendi.");
  };

  // Remove repair from selected list
  const handleRemoveRepair = (id: string) => {
    const updatedList = selectedRepairsList.filter((item) => item.id !== id);
    setSelectedRepairsList(updatedList);
    recalculateTotals(updatedList);
  };

  // Handle Category selection change inside modal
  const handleCategoryChange = (catName: string) => {
    setSelectedCategoryName(catName);
    setSelectedOptionIndex(0);
    const catObj = selectedModel?.categories.find((c) => c.category === catName);
    if (catObj && catObj.options.length > 0) {
      const opt = catObj.options[0];
      setPartCost(cleanNumericPrice(opt.price));
      setIssueDescription(`${selectedModel?.model} ${opt.name}`);
    } else {
      setPartCost("0");
      setIssueDescription(`${selectedModel?.model} Onarımı`);
    }
  };

  // Handle Option selection change inside modal
  const handleOptionChange = (optIdx: number) => {
    setSelectedOptionIndex(optIdx);
    const catObj = selectedModel?.categories.find((c) => c.category === selectedCategoryName);
    if (catObj && catObj.options[optIdx]) {
      const opt = catObj.options[optIdx];
      setPartCost(cleanNumericPrice(opt.price));
      setIssueDescription(`${selectedModel?.model} ${opt.name}`);
    }
  };

  const resetManageForm = () => {
    setEditingPartId(null);
    setManageModel("");
    setManageCategory("");
    setManagePartName("");
    setManagePrice("");
  };

  const startEditPart = (row: ManagedPartRecord) => {
    setEditingPartId(row.id);
    setManageBrand(row.brand);
    setManageModel(row.model);
    setManageCategory(row.category);
    setManageType(row.type);
    setManagePartName(row.partName);
    setManagePrice(row.price);
    window.scrollTo({ top: 120, behavior: "smooth" });
  };

  const addManagedPart = async () => {
    if (!manageModel.trim() || !manageCategory.trim() || !managePartName.trim() || !managePrice.trim()) {
      toast.error("Marka/model/parça/fiyat alanlarını doldurun.");
      return;
    }
    setManageSaving(true);
    try {
      const url = editingPartId ? `/api/repair-price-items/${editingPartId}` : "/api/repair-price-items";
      const method = editingPartId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: manageBrand,
          model: manageModel.trim(),
          category: manageCategory.trim(),
          partType: manageType,
          partName: managePartName.trim(),
          price: Number(managePrice),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kayıt kaydedilemedi");
      const row = json.data;
      const updatedRecord: ManagedPartRecord = {
        id: row.id,
        brand: row.brand,
        model: row.model,
        category: row.category,
        type: row.partType,
        partName: row.partName,
        price: String(Number(row.price || 0)),
      };

      if (editingPartId) {
        setManagedParts((prev) => prev.map((x) => (x.id === editingPartId ? updatedRecord : x)));
        toast.success("Parça fiyat kaydı güncellendi.");
      } else {
        setManagedParts((prev) => [updatedRecord, ...prev]);
        toast.success("Yeni parça fiyat kaydı eklendi.");
      }
      resetManageForm();
    } catch (error: any) {
      toast.error(error?.message || "İşlem başarısız.");
    } finally {
      setManageSaving(false);
    }
  };

  const deleteManagedPart = async (id: string) => {
    try {
      const res = await fetch(`/api/repair-price-items/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Kayıt silinemedi");
      setManagedParts((prev) => prev.filter((x) => x.id !== id));
      if (editingPartId === id) resetManageForm();
      toast.success("Kayıt silindi.");
    } catch (error: any) {
      toast.error(error?.message || "Kayıt silinemedi.");
    }
  };


  // Helper: map brand to manufacturer for the database
  const getSaveDetails = (modelGroup: GroupedModel) => {
    const raw = modelGroup.model.trim();
    if (modelGroup.brand === "iPhone" || modelGroup.brand === "iPad" || modelGroup.brand === "MacBook") {
      return { brand: "Apple", model: raw };
    }
    // Android matching
    const upper = raw.toUpperCase();
    if (upper.includes("SAMSUNG")) return { brand: "Samsung", model: raw.replace(/SAMSUNG/gi, "").trim() };
    if (upper.includes("XIAOMI")) return { brand: "Xiaomi", model: raw.replace(/XIAOMI/gi, "").trim() };
    if (upper.includes("REDMI")) return { brand: "Xiaomi", model: raw };
    if (upper.includes("HUAWEI")) return { brand: "Huawei", model: raw.replace(/HUAWEI/gi, "").trim() };

    return { brand: "Diğer", model: raw };
  };

  // Form submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      let finalCustomerId = selectedCustomerId;

      // 1. Create customer if new
      if (customerMode === "CREATE" || selectedCustomerId === "new") {
        if (!newCustName || !newCustPhone) {
          toast.warning("Lütfen müşteri adı ve telefonunu doldurun.");
          setSubmitting(false);
          return;
        }

        const res = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: newCustName,
            phone: newCustPhone,
            email: newCustEmail || null,
            notes: "Cihaz Fiyat Listesinden otomatik müşteri kaydı.",
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Müşteri oluşturulamadı.");
        finalCustomerId = json.id || json.data?.id;
      }

      if (!finalCustomerId) {
        toast.warning("Lütfen bir müşteri seçin veya yeni kayıt oluşturun.");
        setSubmitting(false);
        return;
      }

      let finalDeviceId = selectedDeviceId;

      if (selectedDeviceId) {
        // Optionally update existing device details if they were modified in the form
        const existingDev = devices.find((d) => d.id === selectedDeviceId);
        const hasChanges =
          existingDev &&
          (existingDev.storage !== newDevStorage ||
            existingDev.color !== newDevColor ||
            existingDev.imei !== newDevImei ||
            existingDev.conditionNote !== newDevCondNote);

        if (hasChanges) {
          try {
            await fetch(`/api/devices/${selectedDeviceId}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                storage: newDevStorage,
                imei: newDevImei || null,
                color: newDevColor || null,
                conditionNote: newDevCondNote || null,
              }),
            });
          } catch (err) {
            console.error("Cihaz bilgileri güncellenirken hata oluştu:", err);
          }
        }
      } else {
        // 2. Create device
        const { brand, model } = getSaveDetails(selectedModel!);
        const devRes = await fetch("/api/devices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: finalCustomerId,
            brand,
            model,
            storage: newDevStorage,
            imei: newDevImei || null,
            color: newDevColor || null,
            conditionNote: newDevCondNote || null,
          }),
        });
        const devJson = await devRes.json();
        if (!devRes.ok) throw new Error(devJson.error ?? "Cihaz oluşturulamadı.");
        finalDeviceId = devJson.id || devJson.data?.id;
      }

      // 3. Create repair record
      const totalCost = Number(partCost) + Number(laborCost);

      const autoChecklist: Record<string, "OK" | "BAD" | "NA"> = {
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
      };

      selectedRepairsList.forEach((item) => {
        const checkStr = `${item.category} ${item.optionName}`.toUpperCase();
        if (checkStr.includes("EKRAN") || checkStr.includes("DOKUNMATİK")) {
          autoChecklist.screen = "BAD";
        }
        if (checkStr.includes("BATARYA") || checkStr.includes("PİL") || checkStr.includes("BATTERY")) {
          autoChecklist.battery = "BAD";
        }
        if (checkStr.includes("ÖN KAMERA")) {
          autoChecklist.frontCam = "BAD";
        } else if (checkStr.includes("ARKA KAMERA") || checkStr.includes("KAMERA")) {
          autoChecklist.backCam = "BAD";
        }
        if (
          checkStr.includes("ŞARJ") ||
          checkStr.includes("SOKET") ||
          checkStr.includes("KONNEKTÖR") ||
          checkStr.includes("TYPE-C") ||
          checkStr.includes("LIGHTNING")
        ) {
          autoChecklist.chargingPort = "BAD";
        }
        if (checkStr.includes("AHİZE") || checkStr.includes("HOPARLÖR") || checkStr.includes("SES")) {
          if (checkStr.includes("SES TUŞ")) {
            autoChecklist.buttons = "BAD";
          } else {
            autoChecklist.speaker = "BAD";
          }
        }
        if (checkStr.includes("MİKROFON")) {
          autoChecklist.mic = "BAD";
        }
        if (checkStr.includes("WİFİ") || checkStr.includes("BLUETOOTH")) {
          autoChecklist.wifi = "BAD";
        }
        if (checkStr.includes("ŞEBEKE") || checkStr.includes("SİNYAL") || checkStr.includes("ANTEN")) {
          autoChecklist.network = "BAD";
        }
        if (checkStr.includes("TUŞ") || checkStr.includes("BUTON") || checkStr.includes("POWER") || checkStr.includes("HOME")) {
          autoChecklist.buttons = "BAD";
        }
        if (checkStr.includes("FACE ID") || checkStr.includes("TRUDEP")) {
          autoChecklist.frontCam = "BAD";
        }
      });

      const repRes = await fetch("/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: finalDeviceId,
          issueDescription: issueDescription || "Cihaz Onarımı",
          diagnosisNote: JSON.stringify({
            checklist: autoChecklist,
            note: newDevCondNote || "",
          }),
          laborCost: Number(laborCost),
          partCost: Number(partCost),
          totalCost,
          status: "RECEIVED",
        }),
      });

      const repJson = await repRes.json();
      if (!repRes.ok) throw new Error(repJson.error ?? "Servis kaydı oluşturulamadı.");

      toast.success("Teknik servis talebi başarıyla açıldı!");

      // Refresh customers and devices lists
      const custRes = await fetch("/api/customers");
      const custJson = await custRes.json();
      if (custRes.ok) {
        setCustomers(custJson.data || custJson);
      }

      const devResList = await fetch("/api/devices");
      const devJsonList = await devResList.json();
      if (devResList.ok) {
        setDevices(devJsonList.data || devJsonList);
      }

      setSelectedModel(null);
    } catch (error: any) {
      toast.error(error.message || "Bir hata oluştu.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategoryObj = selectedModel?.categories.find((c) => c.category === selectedCategoryName);
  const totalCategoryCount = useMemo(() => groupedModels.reduce((sum, model) => sum + model.categories.length, 0), [groupedModels]);
  const totalOptionCount = useMemo(() => groupedModels.reduce((sum, model) => sum + model.categories.reduce((s, c) => s + c.options.length, 0), 0), [groupedModels]);

  // --- Visual-only helpers (icons) — no business logic below this line ---
  const IconPencil = ({ className = "w-4 h-4" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
  const IconPlus = ({ className = "w-4 h-4" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
  const IconClose = ({ className = "w-4 h-4" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
  const IconChevronDown = ({ className = "w-4 h-4" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
  const IconWarning = ({ className = "w-4 h-4" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
  const IconSearch = ({ className = "w-4 h-4" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
  const IconSend = ({ className = "w-4 h-4" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );

  // Device icon by brand, used on model cards
  const getDeviceIcon = (brand: GroupedModel["brand"], className = "w-5 h-5") => {
    if (brand === "iPad") {
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
          <line x1="12" y1="18" x2="12.01" y2="18" />
        </svg>
      );
    }
    if (brand === "MacBook") {
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
          <line x1="2" y1="20" x2="22" y2="20" />
        </svg>
      );
    }
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <rect x="6" y="2" width="12" height="20" rx="2" ry="2" />
        <line x1="12" y1="17.5" x2="12.01" y2="17.5" />
      </svg>
    );
  };

  // Repair category icon, used inside each model card's accordion
  const getCategoryIcon = (category: string, className = "w-4 h-4") => {
    if (category === "BATARYA DEĞİŞİMİ") {
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="7" width="18" height="10" rx="2" />
          <line x1="22" y1="10.5" x2="22" y2="13.5" />
        </svg>
      );
    }
    if (category === "EKRAN DEĞİŞİMİ") {
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="2" width="12" height="20" rx="2" />
          <line x1="9" y1="18" x2="15" y2="18" />
        </svg>
      );
    }
    if (category === "FACE ID TRUDEP DEĞİŞİMİ") {
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8V6a2 2 0 0 1 2-2h2" />
          <path d="M4 16v2a2 2 0 0 0 2 2h2" />
          <path d="M20 8V6a2 2 0 0 0-2-2h-2" />
          <path d="M20 16v2a2 2 0 0 1-2 2h-2" />
          <circle cx="9" cy="11" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="15" cy="11" r="0.8" fill="currentColor" stroke="none" />
          <path d="M9 15.2c1.2 1 4.8 1 6 0" />
        </svg>
      );
    }
    if (category === "ARKA CAM DEĞİŞİMİ") {
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="2" width="14" height="20" rx="3" />
          <circle cx="15" cy="6.5" r="1.4" />
        </svg>
      );
    }
    if (category === "ARKA KAMERA DEĞİŞİMİ") {
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8a2 2 0 0 1 2-2h1.2l1.1-1.6A2 2 0 0 1 9.9 3.6h4.2a2 2 0 0 1 1.6.8L17 6h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8z" />
          <circle cx="12" cy="13" r="3.1" />
        </svg>
      );
    }
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    );
  };

  const brandBadgeClass = (brand: GroupedModel["brand"]) => {
    if (brand === "iPhone") return "bg-emerald-500";
    if (brand === "iPad") return "bg-blue-500";
    if (brand === "MacBook") return "bg-blue-500";
    return "bg-amber-500";
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="page-head">
        <div>
          <h1>Parça Fiyatları</h1>
          <p>Modellere göre tamir ve parça değişim fiyatları.</p>
        </div>
      </div>

      {/* Stat cards */}
            <dl className="panel grid grid-cols-3 gap-5 p-5">
        <div className="figure small">
          <dt>Model</dt>
          <dd>{groupedModels.length}</dd>
        </div>
        <div className="figure small">
          <dt>Onarım türü</dt>
          <dd>{totalCategoryCount}</dd>
        </div>
        <div className="figure small">
          <dt>Fiyat kaydı</dt>
          <dd>{totalOptionCount}</dd>
        </div>
      </dl>

      {/* Manage parts panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 mb-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="panel-title">{editingPartId ? "Fiyatı düzenle" : "Fiyat ekle"}</h2>
        </div>
        <div className="form-grid-4">
          <label className="form-label">Marka<select className="field" value={manageBrand} onChange={(e) => setManageBrand(e.target.value as ManagedPartRecord["brand"])}>
            <option value="iPhone">iPhone</option>
            <option value="Android">Android</option>
            <option value="iPad">iPad</option>
            <option value="MacBook">MacBook</option>
          </select></label>
          <label className="form-label">Model<input className="field" placeholder="Örneğin iPhone 13" value={manageModel} onChange={(e) => setManageModel(e.target.value)} /></label>
          <label className="form-label">Onarım türü<input className="field" placeholder="Örneğin Ekran değişimi" value={manageCategory} onChange={(e) => setManageCategory(e.target.value)} /></label>
          <label className="form-label">Parça türü<select className="field" value={manageType} onChange={(e) => setManageType(e.target.value as ManagedPartRecord["type"])}>
            <option value="original">Orijinal</option>
            <option value="equivalent">Muadil</option>
            <option value="revision">Revize</option>
          </select></label>
        </div>
        <div className="form-grid-4">
          <label className="form-label">Parça ya da işlem adı<input className="field" value={managePartName} onChange={(e) => setManagePartName(e.target.value)} /></label>
          <label className="form-label">Fiyat (TL)<input className="field" placeholder="Örneğin 3500" value={managePrice} onChange={(e) => setManagePrice(e.target.value)} /></label>
          <div className="flex items-end gap-2 sm:col-span-2">
            <button type="button" className="primary-btn flex-1" onClick={() => void addManagedPart()} disabled={manageSaving}>
              {manageSaving ? "Kaydediliyor..." : editingPartId ? "Güncelle" : "Ekle"}
            </button>
            {editingPartId && (
              <button type="button" className="plain-btn" onClick={resetManageForm}>
                Vazgeç
              </button>
            )}
          </div>
        </div>
        <div className="panel-scroll rounded-xl border border-slate-200" style={{ maxHeight: 220 }}>
          {managedParts.length === 0 ? (
            <div className="empty-box">Henüz kendi fiyatınızı eklemediniz.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Marka</th>
                  <th>Model</th>
                  <th>Arıza</th>
                  <th>Tip</th>
                  <th>Parça</th>
                  <th>Fiyat</th>
                  <th className="text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {managedParts.map((row) => (
                  <tr key={row.id} className={editingPartId === row.id ? "bg-blue-50/60" : undefined}>
                    <td><strong>{row.brand}</strong></td>
                    <td>{row.model}</td>
                    <td>{row.category}</td>
                    <td>{{ original: "Orijinal", equivalent: "Muadil", revision: "Revize" }[row.type]}</td>
                    <td>{row.partName}</td>
                    <td><strong className="text-blue-700 tabular-nums">{Number(row.price).toLocaleString("tr-TR")} TL</strong></td>
                    <td className="text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          className="px-2.5 py-1 rounded-lg border border-blue-200 text-blue-700 text-xs font-bold hover:bg-blue-50 transition"
                          onClick={() => startEditPart(row)}
                        >
                          Düzenle
                        </button>
                        <button
                          type="button"
                          className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 transition"
                          onClick={() => void deleteManagedPart(row.id)}
                        >
                          Sil
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="search-box">
          <IconSearch className="h-4 w-4" />
          <input className="field" aria-label="Model ya da onarım ara" placeholder="Model ya da onarım" value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setShown(12); }} />
        </div>
        <div className="segments" role="group" aria-label="Marka">
          {(["Tümü", "iPhone", "Android", "iPad", "MacBook"] as const).map((tab) => (
            <button key={tab} type="button" aria-pressed={selectedTab === tab} onClick={() => { setSelectedTab(tab); setShown(12); }}>{tab}</button>
          ))}
        </div>
      </div>

      {/* Pricing Grid */}
      {filteredModels.length === 0 ? (
        <div className="panel"><div className="empty-box">{groupedModels.length === 0 ? "Henüz fiyat yok. Yukarıdan ekleyin." : "Bu aramaya uyan model yok."}</div></div>
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredModels.slice(0, shown).map((modelGroup) => (
            <div
              key={modelGroup.model}
              className="panel overflow-hidden"
            >
              <h2 className="panel-title px-4 pt-4">{readable(modelGroup.model)}</h2>

              {/* Accordion list of repairs */}
              <div className="mt-2 divide-y divide-slate-100">
                {modelGroup.categories.map((cat) => {
                  const isExpanded = expandedKeys[`${modelGroup.model}-${cat.category}`];
                  return (
                    <div key={cat.category}>
                      {/* Accordion Trigger */}
                      <button
                        type="button"
                        onClick={() => toggleAccordion(modelGroup.model, cat.category)}
                        aria-expanded={Boolean(isExpanded)}
                        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-50"
                      >
                        {readable(cat.category)}
                        <IconChevronDown className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
                      </button>

                      {/* Accordion Content */}
                      {isExpanded && (
                        <div className="px-4 pb-3">
                          <div className="grid gap-2">
                            {cat.options.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center justify-between gap-3 text-sm">
                                <span className="min-w-0 text-slate-700">{readable(opt.name)}</span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">
                                    {opt.price.includes("TEKLİF") ? "Teklif alın" : `${opt.price} TL`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const existing = managedParts.find(
                                        (m) => modelKey(fullModel(m)) === modelKey(modelGroup.model) && m.partName.trim() === opt.name && getCategoryFromRow({ category: m.category, originalName: m.partName, equivalentName: "", revisionName: "" } as PriceRecord) === cat.category && m.type === opt.type
                                      );
                                      if (existing) {
                                        startEditPart(existing);
                                      } else {
                                        setEditingPartId(null);
                                        setManageBrand(modelGroup.brand);
                                        setManageModel(modelGroup.model);
                                        setManageCategory(cat.category);
                                        setManageType(opt.type);
                                        setManagePartName(opt.name);
                                        setManagePrice(cleanNumericPrice(opt.price));
                                        window.scrollTo({ top: 120, behavior: "smooth" });
                                      }
                                    }}
className="row-btn"
                                  >
                                    Düzenle
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 p-3">
                <button type="button" onClick={() => handleOpenModal(modelGroup)} className="plain-btn w-full justify-center">Servis kaydı aç</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {filteredModels.length > shown && (
        <div className="flex justify-center">
          <button type="button" className="plain-btn" onClick={() => setShown((n) => n + 12)}>Daha fazla göster ({filteredModels.length - shown} model)</button>
        </div>
      )}

      {/* CREATE TECHNICAL SERVICE REQUEST MODAL */}
      {selectedModel && (
        <div className="fixed inset-0 bg-slate-900/45 grid place-items-center z-[100] p-4">
          <div className="w-full max-w-[640px] max-h-[90vh] flex flex-col overflow-hidden bg-white rounded-xl border border-slate-200 shadow-xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-6 py-5 border-b border-slate-100 bg-slate-50/70">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900">Yeni servis kaydı</h3>
                <p className="text-xs text-slate-600 mt-0.5 truncate">{readable(selectedModel.model)}</p>
              </div>
              <button
                onClick={() => setSelectedModel(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-600 transition shrink-0"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <form onSubmit={handleSubmit} className="overflow-y-auto flex flex-col">
              <div className="p-6 flex flex-col gap-6">
                {/* SECTION 1: CUSTOMER */}
                <div>
                  <h4 className="panel-title mb-3">Müşteri</h4>

                  <div className="flex flex-col gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Müşteri Seçimi</label>
                      <select
                        value={selectedCustomerId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedCustomerId(val);
                          setSelectedDeviceId("");
                          setNewDevStorage("128GB");
                          setNewDevColor("");
                          setNewDevImei("");
                          setNewDevCondNote("");
                          if (val === "new") {
                            setCustomerMode("CREATE");
                          } else {
                            setCustomerMode("SELECT");
                          }
                        }}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                      >
                        <option value="">Müşteri seçin</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.fullName} ({c.phone})
                          </option>
                        ))}
                        <option value="new" className="font-bold text-blue-600">
                          [+] Yeni Müşteri Tanımla
                        </option>
                      </select>
                    </div>

                    {(customerMode === "CREATE" || selectedCustomerId === "new") && (
                      <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                        <div className="col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Müşteri Adı Soyadı *</label>
                          <input
                            type="text"
                            placeholder="Örn: Ahmet Sevim"
                            value={newCustName}
                            onChange={(e) => setNewCustName(e.target.value)}
                            required
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Telefon Numarası *</label>
                          <input
                            type="text"
                            placeholder="Örn: 0555..."
                            value={newCustPhone}
                            onChange={(e) => setNewCustPhone(e.target.value)}
                            required
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">E-Posta Adresi</label>
                          <input
                            type="email"
                            placeholder="Örn: mail@adres.com"
                            value={newCustEmail}
                            onChange={(e) => setNewCustEmail(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* SECTION 2: DEVICE */}
                <div>
                  <h4 className="panel-title mb-3">Cihaz</h4>

                  {/* Quick Device Selector */}
                  {selectedCustomerId && selectedCustomerId !== "new" && customerDevices.length > 0 && (
                    <div className="mb-4">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Kayıtlı Cihazlardan Seç (Hızlı Seçim)</label>
                      <select
                        value={selectedDeviceId}
                        onChange={(e) => {
                          const devId = e.target.value;
                          setSelectedDeviceId(devId);
                          if (devId) {
                            const dev = customerDevices.find((d) => d.id === devId);
                            if (dev) {
                              setNewDevStorage(dev.storage || "128GB");
                              setNewDevColor(dev.color || "");
                              setNewDevImei(dev.imei || "");
                              setNewDevCondNote(dev.conditionNote || "");
                            }
                          } else {
                            setNewDevStorage("128GB");
                            setNewDevColor("");
                            setNewDevImei("");
                            setNewDevCondNote("");
                          }
                        }}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                      >
                        <option value="">Yeni cihaz</option>
                        {customerDevices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.brand} {d.model} ({d.storage || "Kapasite Yok"} - {d.color || "Renk Yok"} - {d.imei || "IMEI Yok"})
                          </option>
                        ))}
                      </select>
                      {(() => {
                        const selectedDev = customerDevices.find((d) => d.id === selectedDeviceId);
                        if (selectedDev && selectedDev.model.toLowerCase().replace(/\s+/g, "") !== selectedModel.model.toLowerCase().replace(/\s+/g, "")) {
                          return (
                            <div className="flex items-center gap-1.5 mt-1.5 text-xs font-semibold text-amber-700">
                              <IconWarning className="w-3.5 h-3.5 shrink-0" />
                              Uyarı: Seçtiğiniz cihaz modeli ({selectedDev.brand} {selectedDev.model}) ile fiyatını incelediğiniz model ({readable(selectedModel.model)}) uyuşmuyor.
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Cihaz Markası</label>
                      <input
                        type="text"
                        value={getSaveDetails(selectedModel).brand}
                        disabled
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Model</label>
                      <input
                        type="text"
                        value={readable(selectedModel.model)}
                        disabled
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Kapasite / Hafıza</label>
                      <select
                        value={newDevStorage}
                        onChange={(e) => setNewDevStorage(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                      >
                        <option value="64GB">64 GB</option>
                        <option value="128GB">128 GB</option>
                        <option value="256GB">256 GB</option>
                        <option value="512GB">512 GB</option>
                        <option value="1TB">1 TB</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Renk</label>
                      <input
                        type="text"
                        placeholder="Örn: Uzay Grisi"
                        value={newDevColor}
                        onChange={(e) => setNewDevColor(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">IMEI Numarası</label>
                      <input
                        type="text"
                        placeholder="15 Haneli IMEI"
                        value={newDevImei}
                        onChange={(e) => setNewDevImei(e.target.value)}
                        maxLength={15}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Fiziksel Durum / Çizikler</label>
                      <input
                        type="text"
                        placeholder="Örn: Ekranda hafif kılcal çizik"
                        value={newDevCondNote}
                        onChange={(e) => setNewDevCondNote(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 3: REPAIR SELECTION */}
                <div>
                  <h4 className="panel-title mb-3">Onarım ve fiyat</h4>

                  <div className="flex flex-col gap-3">
                    <div className="grid gap-3 items-end" style={{ gridTemplateColumns: "1fr 1.2fr auto" }}>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Arıza Grubu</label>
                        <select
                          value={selectedCategoryName}
                          onChange={(e) => handleCategoryChange(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                        >
                          {selectedModel.categories.map((c) => (
                            <option key={c.category} value={c.category}>
                              {readable(c.category)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Yedek Parça / Onarım Tipi</label>
                        <select
                          value={selectedOptionIndex}
                          onChange={(e) => handleOptionChange(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                        >
                          {selectedCategoryObj?.options.map((opt, idx) => (
                            <option key={idx} value={idx}>
                              {readable(opt.name)} ({opt.price.includes("TEKLİF") ? "Teklif alın" : `${opt.price} TL`})
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddRepair}
                        className="h-9 px-5 rounded-lg border-none bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold flex items-center justify-center transition-colors"
                      >
                        Ekle
                      </button>
                    </div>

                    {/* Selected repairs list */}
                    {selectedRepairsList.length > 0 && (
                      <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-900 mb-2.5">
                          <span>Seçilen Onarım Kalemleri ({selectedRepairsList.length})</span>
                          <span className="text-blue-600 tabular-nums">
                            Toplam: {selectedRepairsList.reduce((sum, item) => sum + item.partCost + item.laborCost, 0)} TL
                          </span>
                        </div>
                        <div className="flex flex-col gap-2">
                          {selectedRepairsList.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                            >
                              <div className="flex-1 min-w-0">
                                <span className="font-bold text-blue-600">{readable(item.category)}:</span>{" "}
                                <span className="text-slate-800">{item.optionName}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-slate-600 font-semibold tabular-nums">
                                  {item.partCost.toLocaleString("tr-TR")} TL parça, {item.laborCost.toLocaleString("tr-TR")} TL işçilik
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRepair(item.id)}
                                  className="p-1 rounded-md text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition"
                                  title="Sil"
                                >
                                  <IconClose className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Yapılacak İşlem Açıklaması *</label>
                      <textarea
                        value={issueDescription}
                        onChange={(e) => setIssueDescription(e.target.value)}
                        rows={2}
                        required
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-[inherit] resize-none outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Yedek Parça Bedeli (TL)</label>
                        <input
                          type="number"
                          value={partCost}
                          onChange={(e) => setPartCost(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">İşçilik Bedeli (TL)</label>
                        <input
                          type="number"
                          value={laborCost}
                          onChange={(e) => setLaborCost(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-blue-600 mb-1">Toplam Fiyat</label>
                        <div className="w-full px-3 py-2 rounded-lg border border-blue-600 bg-blue-50 text-blue-600 font-bold text-[0.95rem] tabular-nums text-center">
                          {Number(partCost || 0) + Number(laborCost || 0)} TL
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedModel(null)}
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-lg border border-slate-200 bg-transparent text-slate-700 text-sm font-semibold hover:bg-slate-100 transition"
                >
                  İptal Et
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-lg border-none bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-bold flex items-center gap-1.5 transition-colors"
                >
                  {submitting ? "Kaydediliyor..." : "Servis Talebi Aç"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
