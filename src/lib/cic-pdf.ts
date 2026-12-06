import "server-only";

import { extractText, getDocumentProxy } from "unpdf";

export const MAX_CIC_PDF_BYTES = 5 * 1024 * 1024;
const MAX_CIC_PDF_PAGES = 5;

/** Extracts text from one small, text-layer CIC operation notice. */
export async function extractCicPdfText(bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_CIC_PDF_BYTES) {
    throw new Error("Le PDF CIC est vide ou trop volumineux");
  }
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
    throw new Error("Le fichier n'est pas un PDF CIC valide");
  }

  let pdf;
  try {
    pdf = await getDocumentProxy(bytes, { maxImageSize: 16_777_216 });
  } catch {
    throw new Error("PDF CIC chiffré, malformé ou illisible");
  }
  if (pdf.numPages < 1 || pdf.numPages > MAX_CIC_PDF_PAGES) {
    throw new Error("Le PDF CIC doit contenir au plus cinq pages");
  }

  let extracted: { text: string | string[] };
  try {
    extracted = await extractText(pdf);
  } catch {
    throw new Error("PDF CIC chiffré, malformé ou illisible");
  }
  const text = Array.isArray(extracted.text) ? extracted.text.join("\n") : extracted.text;
  if (!text.trim()) throw new Error("PDF CIC sans texte exploitable");
  return text;
}
