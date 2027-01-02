import { createPdfDocument } from "@/lib/pdf-text";

type BuybackPdfPayload = {
  dealId: string;
  customerName: string;
  customerPhone: string;
  customerNationalId: string;
  deviceBrand: string;
  deviceModel: string;
  deviceImei: string;
  offeredPrice: number;
  agreedPrice: number | null;
  reconciliationLink?: string;
};

function createPdfBuffer(builder: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = createPdfDocument({ size: "A4", margin: 40 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    builder(doc);
    doc.end();
  });
}

async function buildTemplate1(payload: BuybackPdfPayload) {
  return createPdfBuffer((doc) => {
    doc.fontSize(16).text("Teklif Özeti", { align: "center" });
    doc.moveDown();
    doc.fontSize(11);
    doc.text(`İşlem No: ${payload.dealId}`);
    doc.text(`Müşteri: ${payload.customerName}`);
    doc.text(`Telefon: ${payload.customerPhone}`);
    doc.text(`Marka/Model: ${payload.deviceBrand} ${payload.deviceModel}`);
    doc.text(`IMEI: ${payload.deviceImei || "-"}`);
    doc.moveDown();
    doc.text(`Teklif Fiyatı: ${payload.offeredPrice.toFixed(2)} TL`);
    doc.text(`Anlaşılan Fiyat: ${payload.agreedPrice == null ? "-" : `${payload.agreedPrice.toFixed(2)} TL`}`);
  });
}

async function buildTemplate2(payload: BuybackPdfPayload) {
  return createPdfBuffer((doc) => {
    doc.fontSize(16).fillColor("#1e293b").text("İkinci El Alım Satım Belgesi", { align: "center" });
    doc.moveDown(1.5);
    
    doc.fontSize(12).fillColor("#334155").text("1. Taraflar ve bilgiler", { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor("#475569");
    doc.text(`Satıcı (Müşteri): ${payload.customerName}`);
    doc.text(`TC Kimlik: ${payload.customerNationalId || "-"}`);
    doc.text(`Telefon: ${payload.customerPhone}`);
    doc.moveDown(1);
    
    doc.fontSize(12).fillColor("#334155").text("2. Cihaz ve bedel bilgileri", { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor("#475569");
    doc.text(`Malzeme Cinsi: Cep Telefonu`);
    doc.text(`Model: ${payload.deviceBrand} ${payload.deviceModel}`);
    doc.text(`Seri/IMEI: ${payload.deviceImei || "-"}`);
    doc.text(`Alım Bedeli: ${(payload.agreedPrice ?? payload.offeredPrice).toFixed(2)} TL`);
    doc.text(`Tarih: ${new Date().toLocaleDateString("tr-TR")}`);
    doc.moveDown(1.5);

    // Kimlik Fotokopisi Alanı
    doc.save();
    doc.strokeColor("#cbd5e1");
    doc.lineWidth(1);
    doc.dash(4, { space: 4 });
    const currentY = doc.y;
    doc.rect(40, currentY, 515, 100).stroke();
    doc.restore();
    
    doc.fontSize(8).fillColor("#94a3b8");
    doc.text("Bu alana kimlik veya ehliyet görseli ya da fotokopisi eklenecektir", 40, currentY + 45, { align: "center", width: 515 });
    doc.moveDown(7);

    // Imza Alanlari
    doc.fontSize(11).fillColor("#1e293b");
    const sigY = doc.y;
    doc.save();
    doc.strokeColor("#cbd5e1");
    doc.rect(40, sigY, 240, 80).stroke();
    doc.fontSize(10).fillColor("#1e293b");
    doc.text("Satıcı (müşteri) beyanı", 50, sigY + 10);
    doc.fontSize(8).fillColor("#64748b");
    doc.text(`İsim: ${payload.customerName}`, 50, sigY + 25);
    doc.text("İmza:", 50, sigY + 50);

    doc.rect(315, sigY, 240, 80).stroke();
    doc.fontSize(10).fillColor("#1e293b");
    doc.text("Alıcı (yetkili) beyanı", 325, sigY + 10);
    doc.fontSize(8).fillColor("#64748b");
    doc.text("İsim: Yetkili Personel / Mağaza", 325, sigY + 25);
    doc.text("İmza ve kaşe:", 325, sigY + 50);
    doc.restore();

    doc.moveDown(9);

    // KVKK Metni
    doc.fontSize(7).fillColor("#94a3b8");
    doc.text(
      "KVKK Aydınlatma Beyanı: 6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca, bu formda toplanan kişisel verileriniz (Ad, Soyad, TC Kimlik, Telefon, Cihaz IMEI), ikinci el elektronik cihaz ticaretine dair mevzuat gereği yasal yükümlülüklerin ifası ve iş yeri güvenliğinin sağlanması amacıyla işlenmekte ve arşivlenmektedir. Verileriniz kanunen yetkili kılınan kamu mercileri dışında üçüncü kişilerle paylaşılmayacak olup yasal saklama sürelerinin bitiminde imha edilecektir.",
      { align: "justify", width: 515 }
    );
  });
}

async function buildTemplate3(payload: BuybackPdfPayload) {
  return createPdfBuffer((doc) => {
    doc.fontSize(16).fillColor("#1e293b").text("Geri Alım Taahhütnamesi", { align: "center" });
    doc.moveDown(1.5);
    
    doc.fontSize(10).fillColor("#334155");
    doc.text(
      `Müşteri ${payload.customerName}, mülkiyeti kendisine ait olan aşağıda detayları belirtilen cihazını, geri alım süreci kapsamında teslim ettiğini ve teklif edilen bedeli kabul ettiğini beyan ve taahhüt eder.`,
      { align: "justify" }
    );
    doc.moveDown(1);

    doc.fontSize(12).fillColor("#334155").text("Cihaz ve teklif bilgileri", { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor("#475569");
    doc.text(`Cihaz: ${payload.deviceBrand} ${payload.deviceModel}`);
    doc.text(`IMEI: ${payload.deviceImei || "-"}`);
    doc.text(`Teklif Bedeli: ${payload.offeredPrice.toFixed(2)} TL`);
    if (payload.reconciliationLink) {
      doc.text(`Mutabakat bağlantısı: ${payload.reconciliationLink}`);
    }
    doc.text(`Tarih: ${new Date().toLocaleDateString("tr-TR")}`);
    doc.moveDown(1.5);

    doc.fontSize(10).fillColor("#334155");
    doc.text(
      "Taraflar cihazın ekspertiz, değerleme, veri silme ve sıfırlama işlemlerinin yapılması hususunda mutabık kalmışlardır. Cihaz içindeki her türlü kişisel veri sorumluluğu teslim öncesinde müşteriye aittir.",
      { align: "justify" }
    );
    doc.moveDown(1.5);

    // Imza Alanlari
    doc.fontSize(11).fillColor("#1e293b");
    const sigY = doc.y;
    doc.save();
    doc.strokeColor("#cbd5e1");
    doc.rect(40, sigY, 240, 80).stroke();
    doc.fontSize(10).fillColor("#1e293b");
    doc.text("Teslim eden müşteri", 50, sigY + 10);
    doc.fontSize(8).fillColor("#64748b");
    doc.text(`İsim: ${payload.customerName}`, 50, sigY + 25);
    doc.text("İmza:", 50, sigY + 50);

    doc.rect(315, sigY, 240, 80).stroke();
    doc.fontSize(10).fillColor("#1e293b");
    doc.text("Teslim alan yetkili", 325, sigY + 10);
    doc.fontSize(8).fillColor("#64748b");
    doc.text("İsim: Mağaza Görevlisi", 325, sigY + 25);
    doc.text("İmza:", 325, sigY + 50);
    doc.restore();

    doc.moveDown(9);

    // KVKK Beyani
    doc.fontSize(7).fillColor("#94a3b8");
    doc.text(
      "KVKK Aydınlatma Beyanı: 6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca, bu formda toplanan kişisel verileriniz (Ad, Soyad, TC Kimlik, Telefon, Cihaz IMEI), ikinci el elektronik cihaz ticaretine dair mevzuat gereği yasal yükümlülüklerin ifası ve iş yeri güvenliğinin sağlanması amacıyla işlenmekte ve arşivlenmektedir. Verileriniz yasal saklama sürelerinin bitiminde imha edilecektir.",
      { align: "justify", width: 515 }
    );
  });
}

export async function generateBuybackMailPdfTemplates(payload: BuybackPdfPayload) {
  const [t1, t2, t3] = await Promise.all([
    buildTemplate1(payload),
    buildTemplate2(payload),
    buildTemplate3(payload),
  ]);

  return [
    { filename: `template-1-${payload.dealId}.pdf`, content: t1 },
    { filename: `template-2-${payload.dealId}.pdf`, content: t2 },
    { filename: `template-3-${payload.dealId}.pdf`, content: t3 },
  ];
}

export async function generateBuybackPdfTemplate(payload: BuybackPdfPayload, templateNo: 1 | 2 | 3) {
  if (templateNo === 1) return { filename: `template-1-${payload.dealId}.pdf`, content: await buildTemplate1(payload) };
  if (templateNo === 2) return { filename: `template-2-${payload.dealId}.pdf`, content: await buildTemplate2(payload) };
  return { filename: `template-3-${payload.dealId}.pdf`, content: await buildTemplate3(payload) };
}

export type { BuybackPdfPayload };
