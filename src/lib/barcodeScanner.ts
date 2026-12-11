import { BarcodeDetector } from 'barcode-detector/pure';

const SUPPORTED_FORMATS = [
  'ean_13',
  'code_128',
  'ean_8',
  'upc_a',
  'upc_e',
  'itf',
  'code_39',
  'qr_code',
] as const;

let detectorInstance: BarcodeDetector | null = null;

function getDetector(): BarcodeDetector {
  if (!detectorInstance) {
    detectorInstance = new BarcodeDetector({
      formats: [...SUPPORTED_FORMATS],
    });
  }
  return detectorInstance;
}

export async function detectBarcodeFromSource(
  source: HTMLVideoElement | HTMLImageElement | ImageBitmap | HTMLCanvasElement
): Promise<string | null> {
  try {
    const detector = getDetector();
    const results = await detector.detect(source as any);
    if (!results || results.length === 0) return null;
    for (const item of results) {
      const digits = String(item.rawValue || '').replace(/[^0-9]/g, '');
      if (digits.length >= 8 && digits.length <= 24) {
        return digits;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function detectBarcodeFromImageFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = objectUrl;
    });
    return await detectBarcodeFromSource(img);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
