import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import JsBarcode from 'jsbarcode';
import { ImagePlus, CheckCircle2 } from 'lucide-react';
import {
  LOYALTY_CARD_RULES,
  LoyaltyRetailerId,
  matchLoyaltyBarcode,
} from '../lib/loyaltyCards';

export interface SavedLoyaltyCard {
  retailerId: LoyaltyRetailerId;
  cardNumber: string;
}

export function LoyaltyCardScanner({
  retailerId,
  onCardLinked,
}: {
  retailerId?: LoyaltyRetailerId;
  onCardLinked: (card: SavedLoyaltyCard) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();
    let controls: { stop: () => void } | null = null;
    let active = true;

    async function startCamera() {
      try {
        if (!videoRef.current) return;
        controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          videoRef.current,
          (result) => {
            if (!active || !result) return;
            const matched = matchLoyaltyBarcode(result.getText(), retailerId);
            if (matched) {
              active = false;
              if (navigator.vibrate) navigator.vibrate(80);
              controls?.stop();
              onCardLinked({
                retailerId: matched.retailer.id,
                cardNumber: matched.cardNumber,
              });
            }
          }
        );
      } catch {
        setErrorMsg('Camera access unavailable. Use "Snap Photo / Upload Back of Card" below.');
      }
    }

    startCamera();
    return () => {
      active = false;
      controls?.stop();
    };
  }, [retailerId, onCardLinked]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const imgUrl = URL.createObjectURL(file);
    try {
      const reader = new BrowserMultiFormatReader();
      const result = await reader.decodeFromImageUrl(imgUrl);
      const matched = matchLoyaltyBarcode(result.getText(), retailerId);
      if (matched) {
        setErrorMsg('');
        onCardLinked({
          retailerId: matched.retailer.id,
          cardNumber: matched.cardNumber,
        });
      } else {
        setErrorMsg(
          `Read "${result.getText()}", which is not a valid ${
            retailerId ? LOYALTY_CARD_RULES[retailerId].name : 'loyalty'
          } card number. Try clearer lighting.`
        );
      }
    } catch {
      setErrorMsg('Could not read barcode from photo. Avoid glare and hold closer.');
    } finally {
      URL.revokeObjectURL(imgUrl);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-black">
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          playsInline
          muted
        />
        <div className="absolute inset-4 border border-white/40 rounded-xl pointer-events-none flex flex-col justify-between p-3">
          <span className="text-xs text-white/90 bg-black/50 px-2.5 py-1 rounded-full self-start">
            Point camera at card barcode — auto-captures instantly
          </span>
          <span className="text-[11px] text-white/75 self-end">
            Ignores batch codes automatically
          </span>
        </div>
      </div>

      {errorMsg && (
        <p className="text-xs text-red-500 font-medium">{errorMsg}</p>
      )}

      <label className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl border border-dashed border-neutral-300 text-sm font-medium cursor-pointer hover:bg-neutral-50">
        <ImagePlus className="w-4 h-4" />
        <span>Snap Photo / Upload Back of Card</span>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handlePhotoUpload}
        />
      </label>
    </div>
  );
}

export function TillBarcodeDisplay({ card }: { card: SavedLoyaltyCard }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rule = LOYALTY_CARD_RULES[card.retailerId];

  useEffect(() => {
    if (!svgRef.current) return;
    try {
      JsBarcode(svgRef.current, card.cardNumber, {
        format: rule.symbology,
        lineColor: '#000000',
        background: '#ffffff',
        width: 2,
        height: 64,
        displayValue: true,
        text: rule.formatDisplay(card.cardNumber),
        fontSize: 14,
        margin: 8,
      });
    } catch {
      JsBarcode(svgRef.current, card.cardNumber, {
        format: 'CODE128',
        lineColor: '#000000',
        background: '#ffffff',
        width: 2,
        height: 64,
        displayValue: true,
        text: rule.formatDisplay(card.cardNumber),
        fontSize: 14,
        margin: 8,
      });
    }
  }, [card.cardNumber, rule]);

  return (
    <div className="bg-white p-4 rounded-2xl border shadow-sm flex flex-col items-center">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-2">
        <CheckCircle2 className="w-4 h-4" />
        <span>{rule.programName} Linked</span>
      </div>
      <svg ref={svgRef} className="max-w-full" />
    </div>
  );
}