import { BarcodeDetector } from "barcode-detector/pure";
import { BrowserMultiFormatReader } from "@zxing/browser";
const FORMATS = ["ean_13","code_128","ean_8","upc_a","upc_e","itf","code_39","codabar","qr_code"] as const;
let det: BarcodeDetector | null = null;
function getDet() { if (!det) det = new BarcodeDetector({ formats: [...FORMATS] }); return det; }
export async function detectBarcodeFromSource(src: HTMLVideoElement | HTMLImageElement | ImageBitmap | HTMLCanvasElement): Promise<string | null> {
  try {
    const res = await getDet().detect(src as any);
    for (const r of res || []) { const d = String(r.rawValue || "").replace(/[^0-9]/g, ""); if (d.length >= 8 && d.length <= 24) return d; }
  } catch {}
  try {
    if (src instanceof HTMLVideoElement || src instanceof HTMLImageElement) {
      const reader = new BrowserMultiFormatReader();
      const z = src instanceof HTMLVideoElement ? reader.decodeFromVideoElement(src) : await reader.decodeFromImageElement(src);
      const d = String(z?.getText?.() || "").replace(/[^0-9]/g, "");
      if (d.length >= 8 && d.length <= 24) return d;
    }
  } catch {}
  return null;
}
export async function detectBarcodeFromImageFile(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = url; });
    return await detectBarcodeFromSource(img);
  } finally { URL.revokeObjectURL(url); }
}