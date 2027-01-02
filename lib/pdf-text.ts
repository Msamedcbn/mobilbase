import PDFDocument from "pdfkit";

const FALLBACK: Record<string, string> = { ş: "s", Ş: "S", ğ: "g", Ğ: "G", ı: "i", İ: "I" };

/** PDF'in yerleşik yazı tipinde olmayan Türkçe harfleri en yakınına çevirir; ç, ö ve ü olduğu gibi kalır. */
export function pdfText(value: string | number): string {
  return String(typeof value === "number" ? value.toLocaleString("tr-TR") : value).replace(/[şŞğĞıİ]/g, (c) => FALLBACK[c]);
}

/** Yazdığı her metni `pdfText` süzgecinden geçiren PDF belgesi. */
export function createPdfDocument(options: PDFKit.PDFDocumentOptions): PDFKit.PDFDocument {
  const doc = new PDFDocument(options);
  const write = doc.text.bind(doc) as (...args: unknown[]) => PDFKit.PDFDocument;
  doc.text = ((text: string, ...rest: unknown[]) => write(pdfText(text), ...rest)) as typeof doc.text;
  return doc;
}
