import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import type { LoyaltyRetailerKey } from '../../types';
import { LOYALTY_CARD_RULES, LoyaltyRetailerId } from '../../lib/loyaltyCards';

interface LoyaltyBarcodePreviewProps {
  code: string;
  retailerId?: LoyaltyRetailerKey;
  large?: boolean;
}

export function LoyaltyBarcodePreview({
  code,
  retailerId,
  large = false,
}: LoyaltyBarcodePreviewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const digits = code.replace(/[^0-9]/g, '') || '6001234567890';

  const rule =
    retailerId && retailerId in LOYALTY_CARD_RULES
      ? LOYALTY_CARD_RULES[retailerId as LoyaltyRetailerId]
      : undefined;
  const format =
    rule?.symbology ||
    (digits.length === 13 && digits.startsWith('889') ? 'EAN13' : 'CODE128');

  const formattedText = rule
    ? rule.formatDisplay(digits)
    : digits.replace(/(.{4})/g, '$1 ').trim();

  useEffect(() => {
    if (!svgRef.current) return;
    try {
      JsBarcode(svgRef.current, digits, {
        format,
        lineColor: '#000000',
        background: '#ffffff',
        width: large ? 2.2 : 1.8,
        height: large ? 76 : 52,
        displayValue: false,
        margin: 8,
      });
    } catch {
      // Fallback to CODE128 if an incomplete manual entry fails EAN-13 checksum
      JsBarcode(svgRef.current, digits, {
        format: 'CODE128',
        lineColor: '#000000',
        background: '#ffffff',
        width: large ? 2.2 : 1.8,
        height: large ? 76 : 52,
        displayValue: false,
        margin: 8,
      });
    }
  }, [digits, format, large]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col items-center space-y-2 shadow-xs">
      <svg
        ref={svgRef}
        className={large ? 'w-full max-w-[340px] h-24' : 'w-full max-w-[260px] h-16'}
        role="img"
        aria-label="Scannable loyalty till barcode"
      />
      <span
        className={`font-mono font-extrabold tracking-[0.18em] text-slate-950 select-all tabular-nums ${
          large ? 'text-base' : 'text-xs'
        }`}
      >
        {formattedText}
      </span>
    </div>
  );
}