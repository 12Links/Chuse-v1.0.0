import React from 'react';

interface LoyaltyBarcodePreviewProps {
  code: string;
  large?: boolean;
}

const DIGIT_PATTERNS = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];

export function LoyaltyBarcodePreview({ code, large = false }: LoyaltyBarcodePreviewProps) {
  const digits = code.replace(/[^0-9]/g, '') || '6001234567890';

  let bitStream = '101';
  const mid = Math.floor(digits.length / 2);
  for (let i = 0; i < digits.length; i++) {
    if (i === mid) bitStream += '01010';
    const d = Number(digits[i]) || 0;
    bitStream += DIGIT_PATTERNS[d % 10];
  }
  bitStream += '101';

  const moduleWidth = 2;
  const quietZone = 16;
  const totalWidth = quietZone * 2 + bitStream.length * moduleWidth;
  const barHeight = large ? 76 : 52;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col items-center space-y-2.5 shadow-xs">
      <svg
        viewBox={`0 0 ${totalWidth} ${barHeight + 8}`}
        className={large ? 'w-full max-w-[340px] h-24' : 'w-full max-w-[260px] h-16'}
        role="img"
        aria-label="Scannable loyalty till barcode"
        shapeRendering="crispEdges"
      >
        <rect x="0" y="0" width={totalWidth} height={barHeight + 8} fill="#ffffff" />
        {bitStream.split('').map((bit, idx) =>
          bit === '1' ? (
            <rect
              key={idx}
              x={quietZone + idx * moduleWidth}
              y="4"
              width={moduleWidth}
              height={barHeight}
              fill="#000000"
            />
          ) : null
        )}
      </svg>
      <span
        className={`font-mono font-extrabold tracking-[0.2em] text-slate-950 select-all tabular-nums ${
          large ? 'text-base' : 'text-xs'
        }`}
      >
        {digits.replace(/(.{4})/g, '$1 ').trim()}
      </span>
    </div>
  );
}
