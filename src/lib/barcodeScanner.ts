import { BarcodeDetector } from 'barcode-detector/pure';
import { BrowserMultiFormatReader } from '@zxing/browser';

const SUPPORTED_FORMATS = [
  'ean_13',
  'code_128',
  'ean_8',
  'upc_a',
  'upc_e',
  'itf',
  'code_39',
  'codabar',
  'qr_code',
] as const;

let detectorInstance: BarcodeDetector | null = null;
let zxingReaderInstance: BrowserMultiFormatReader | null = null;

function getDetector(): BarcodeDetector {
  if (!detectorInstance) {
    detectorInstance = new BarcodeDetector({
      formats: [...SUPPORTED_FORMATS],
    });
  }
  return detectorInstance;
}

function getZxingReader(): BrowserMultiFormatReader {
  if (!zxingReaderInstance) {
    zxingReaderInstance = new BrowserMultiFormatReader();
  }
  return zxingReaderInstance;
}

function extractNumericCode(raw: unknown, minLen = 6, maxLen = 24): string | null {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.length >= minLen && digits.length <= maxLen) {
    return digits;
  }
  return null;
}

/**
 * Dual-engine full-frame barcode detector (WASM ZBar + @zxing/browser fallback).
 * Returns ALL unique numeric barcodes visible in a single frame so callers can
 * match retailer-specific card rules and skip secondary batch barcodes.
 */
export async function detectAllBarcodesFromSource(
  source: HTMLVideoElement | HTMLImageElement | ImageBitmap | HTMLCanvasElement
): Promise<string[]> {
  const found = new Set<string>();

  try {
    const results = await getDetector().detect(source as any);
    for (const item of results || []) {
      const code = extractNumericCode(item?.rawValue);
      if (code) found.add(code);
    }
  } catch {
    // Fall through to @zxing/browser single-frame decoder
  }

  if (found.size === 0) {
    try {
      const reader = getZxingReader();
      let result = null;
      if (source instanceof HTMLVideoElement) {
        result = reader.decode(source);
      } else if (source instanceof HTMLImageElement) {
        result = await reader.decodeFromImageElement(source);
      } else if (source instanceof HTMLCanvasElement) {
        result = reader.decodeFromCanvas(source);
      }
      const code = extractNumericCode(result?.getText?.());
      if (code) found.add(code);
    } catch {
      // No barcode found in this frame
    }
  }

  return Array.from(found);
}

export async function detectBarcodeFromSource(
  source: HTMLVideoElement | HTMLImageElement | ImageBitmap | HTMLCanvasElement
): Promise<string | null> {
  const codes = await detectAllBarcodesFromSource(source);
  return codes.find((c) => c.length >= 8) || null;
}

export async function detectAllBarcodesFromImageFile(file: File): Promise<string[]> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = objectUrl;
    });
    return await detectAllBarcodesFromSource(img);
  } catch {
    return [];
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function detectBarcodeFromImageFile(file: File): Promise<string | null> {
  const codes = await detectAllBarcodesFromImageFile(file);
  return codes.find((c) => c.length >= 8) || null;
}
