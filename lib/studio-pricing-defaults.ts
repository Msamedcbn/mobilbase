/** Studio'da henüz fiyat kaydedilmemişse kullanılan plan fiyatları. */
export const DEFAULT_PRICING = {
  Lite: 750,
  Service: 990,
  Pro: 1500,
  Enterprise: 3500,
  freeBranchLimit: 5,
  branchSurchargePrice: 150,
  addons: {
    apiPackPrice: 150,
    dbGbPrice: 200,
    customDevHourly: 1200,
    annualDiscountPct: 15,
  },
  features: {
    Lite: {
      pos: true,
      repairs: true,
      stock: true,
      invoicing: false,
      buyback: false,
      supportLevel: "Standart E-Posta Destek",
    },
    Service: {
      pos: true,
      repairs: true,
      stock: true,
      invoicing: false,
      buyback: false,
      supportLevel: "Öncelikli Destek",
    },
    Pro: {
      pos: true,
      repairs: true,
      stock: true,
      invoicing: true,
      buyback: false,
      supportLevel: "Hızlı Destek (Mesai Saatleri)",
    },
    Enterprise: {
      pos: true,
      repairs: true,
      stock: true,
      invoicing: true,
      buyback: true,
      supportLevel: "7/24 Telefon & SLA Desteği",
    },
  },
};
