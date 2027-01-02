"use client";

import { useState } from "react";
import { isValidImei } from "@/lib/imei";

const FIELDS = [
  { group: "Alıcı (dükkan)", items: [["buyer", "Dükkan veya firma adı"], ["buyerAddress", "Adres"], ["buyerTax", "Vergi dairesi ve no"]] },
  { group: "Satıcı", items: [["seller", "Adı soyadı"], ["sellerId", "T.C. kimlik no"], ["sellerPhone", "Telefon"], ["sellerAddress", "Adres"]] },
  { group: "Cihaz", items: [["device", "Marka ve model"], ["spec", "Renk ve hafıza"], ["imei", "IMEI 1"], ["imei2", "IMEI 2 (varsa)"], ["condition", "Durumu ve kusurları"], ["accessories", "Verilen aksesuarlar"]] },
  { group: "Ödeme", items: [["price", "Tutar (TL)"], ["payment", "Ödeme şekli"], ["date", "Tarih"]] },
] as const;

const NUMERIC = new Set(["sellerId", "sellerPhone", "imei", "imei2", "price"]);

export function ContractForm() {
  const [values, setValues] = useState<Record<string, string>>({});

  function fill(key: string) {
    const value = values[key]?.trim();
    return value ? <strong className="font-bold">{value}</strong> : <span className="text-slate-500">..............................</span>;
  }

  return (
    <div className="mt-10 grid items-start gap-10 lg:grid-cols-[0.8fr_1.2fr] print:mt-0 print:block">
      <form
        className="space-y-8 print:hidden"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          window.print();
        }}
      >
        {FIELDS.map(({ group, items }) => (
          <fieldset key={group}>
            <legend className="text-base font-black">{group}</legend>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {items.map(([key, label]) => {
                const value = values[key] ?? "";
                const badImei = key.startsWith("imei") && value.trim() !== "" && !isValidImei(value);
                return (
                  <div key={key}>
                    <label htmlFor={`f-${key}`} className="block text-sm font-bold text-slate-700">{label}</label>
                    <input
                      id={`f-${key}`}
                      value={value}
                      inputMode={NUMERIC.has(key) ? "numeric" : undefined}
                      aria-invalid={badImei || undefined}
                      aria-describedby={badImei ? `e-${key}` : undefined}
                      onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
                      className="mt-1.5 w-full rounded-lg border border-slate-400 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
                    />
                    {badImei && (
                      <p id={`e-${key}`} className="mt-1 text-sm text-red-700">
                        IMEI hatalı görünüyor. 15 haneyi kontrol edin.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
        <div>
          <button
            type="submit"
            className="w-full rounded-full bg-blue-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 active:translate-y-px sm:w-auto"
          >
            Yazdır veya PDF Kaydet
          </button>
          <p className="mt-3 text-sm text-slate-600">Boş bıraktıklarınız noktalı çıkar, elle doldurabilirsiniz. Bilgiler tarayıcınızdan çıkmaz.</p>
        </div>
      </form>

      <article
        aria-label="Sözleşme metni"
        className="break-words rounded-lg border border-slate-300 bg-white p-6 text-[14px] leading-relaxed text-slate-900 md:p-10 print:border-0 print:p-0 print:text-[11pt] print:leading-normal"
      >
        <h2 className="text-center text-lg font-black">İKİNCİ EL CEP TELEFONU ALIM SATIM SÖZLEŞMESİ</h2>

        <h3 className="mt-6 font-black">1. Taraflar</h3>
        <p className="mt-1">Alıcı: {fill("buyer")}, adres: {fill("buyerAddress")}, vergi dairesi ve no: {fill("buyerTax")}</p>
        <p className="mt-1">
          Satıcı: {fill("seller")}, T.C. kimlik no: {fill("sellerId")}, telefon: {fill("sellerPhone")}, adres: {fill("sellerAddress")}
        </p>

        <h3 className="mt-4 font-black">2. Cihaz</h3>
        <p className="mt-1">
          Marka ve model: {fill("device")}, renk ve hafıza: {fill("spec")}, IMEI 1: {fill("imei")}, IMEI 2: {fill("imei2")}
        </p>
        <p className="mt-1">Durumu ve bilinen kusurları: {fill("condition")}</p>
        <p className="mt-1">Birlikte verilen aksesuarlar: {fill("accessories")}</p>

        <h3 className="mt-4 font-black">3. Bedel</h3>
        <p className="mt-1">
          Cihazın satış bedeli {fill("price")} TL&apos;dir. Ödeme şekli: {fill("payment")}. Satıcı, bedeli eksiksiz aldığını kabul eder.
        </p>

        <h3 className="mt-4 font-black">4. Satıcının beyanları</h3>
        <ol className="mt-1 list-[lower-alpha] space-y-1 pl-5">
          <li>Cihaz kendisine aittir ve satma yetkisi vardır.</li>
          <li>Cihaz çalıntı veya kayıp değildir; üzerinde haciz, rehin veya üçüncü kişilerin hakkı yoktur.</li>
          <li>IMEI numarası değiştirilmemiştir ve cihaz üzerindeki numarayla aynıdır.</li>
          <li>Bildiği arıza, onarım ve parça değişimlerini 2. maddede yazmıştır.</li>
          <li>Cihazdaki hesaplarını (iCloud, Google ve benzeri) kapatmış, kişisel verilerini yedekleyip silmiştir.</li>
        </ol>

        <h3 className="mt-4 font-black">5. Teslim ve sorumluluk</h3>
        <p className="mt-1">
          Cihaz bu sözleşmenin imzalanmasıyla alıcıya teslim edilmiş ve mülkiyeti alıcıya geçmiştir. Satıcının beyanlarının
          doğru olmaması halinde satıcı, aldığı bedeli iade etmeyi ve alıcının bu nedenle uğradığı zararı karşılamayı kabul eder.
        </p>

        <h3 className="mt-4 font-black">6. Kişisel veriler</h3>
        <p className="mt-1">
          Satıcının bu sözleşmedeki bilgileri, alımın belgelenmesi ve yasal yükümlülüklerin yerine getirilmesi amacıyla alıcı
          tarafından saklanır.
        </p>

        <p className="mt-4">Bu sözleşme {fill("date")} tarihinde iki nüsha düzenlenmiş ve taraflarca okunarak imzalanmıştır.</p>

        <div className="mt-8 grid grid-cols-2 gap-8 pb-16 text-center font-bold">
          <p>Satıcı (ad soyad, imza)</p>
          <p>Alıcı (kaşe, imza)</p>
        </div>
      </article>
    </div>
  );
}
