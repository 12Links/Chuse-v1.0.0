import React from 'react';
import { Truck } from 'lucide-react';
import type { StoreId } from '../../types';
import { STORES } from '../../data/catalog';
import { RETAILER_THEMES } from '../../lib/retailerTokens';

interface StoreExclusionBarProps {
  excludedStores: StoreId[];
  onToggleStore: (storeId: StoreId) => void;
  includeTradeoff: boolean;
  onToggleTradeoff: () => void;
  tradeoffLabel?: string;
}

export function StoreExclusionBar({
  excludedStores,
  onToggleStore,
  includeTradeoff,
  onToggleTradeoff,
  tradeoffLabel = 'Factor R35 delivery / petrol per extra store',
}: StoreExclusionBarProps) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3 space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {STORES.map((store) => {
          const isExcluded = excludedStores.includes(store.id);
          const theme = RETAILER_THEMES[store.id];
          return (
            <button
              key={store.id}
              type="button"
              onClick={() => onToggleStore(store.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                isExcluded
                  ? 'bg-transparent text-[var(--text-secondary)] border-[var(--border-subtle)] line-through opacity-60'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
              }`}
            >
              {theme?.shortName || store.name}
            </button>
          );
        })}
      </div>

      <label className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] cursor-pointer text-xs text-[var(--text-primary)]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Truck className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>{tradeoffLabel}</span>
        </span>
        <input
          type="checkbox"
          checked={includeTradeoff}
          onChange={onToggleTradeoff}
          className="w-4 h-4 accent-slate-950 rounded cursor-pointer"
        />
      </label>
    </div>
  );
}
