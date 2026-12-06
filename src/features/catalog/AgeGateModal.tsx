import React from 'react';
import type { Product } from '../../types';

interface AgeGateModalProps {
  product: Product | null;
  onCancel: () => void;
  onConfirm: (product: Product) => void;
}

export function AgeGateModal({ product, onCancel, onConfirm }: AgeGateModalProps) {
  if (!product) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm your age"
      onClick={onCancel}
    >
      <div
        className="bg-[var(--surface-elevated)] rounded-2xl border border-[var(--border-subtle)] max-w-sm w-full p-6 shadow-xl space-y-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-12 rounded-full border-2 border-red-600 text-red-600 font-black text-base flex items-center justify-center mx-auto bg-red-50 dark:bg-red-950/50">
          18+
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-extrabold text-[var(--text-primary)] font-sans">
            Confirm your age (18+)
          </h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            <span className="font-semibold text-[var(--text-primary)]">{product.name}</span> is an
            age-restricted liquor item. Not for persons under the age of 18.
          </p>
        </div>
        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 px-3 rounded-xl border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold text-xs hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            Under 18
          </button>
          <button
            type="button"
            onClick={() => onConfirm(product)}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-950 text-[#FFE600] font-bold text-xs hover:bg-slate-800 cursor-pointer"
          >
            I am 18 or older
          </button>
        </div>
      </div>
    </div>
  );
}
