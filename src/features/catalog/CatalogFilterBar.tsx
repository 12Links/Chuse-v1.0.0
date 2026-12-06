import React from 'react';
import {
  Tag,
  Layers,
  TrendingDown,
  Bookmark,
  ShieldCheck,
  Leaf,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { StoreId } from '../../types';
import { RETAILER_THEMES } from '../../lib/retailerTokens';
import type { DietaryFilter, PromoFilter } from './catalogUtils';

interface CatalogFilterBarProps {
  totalProducts: number;
  filterCounts: {
    specials: number;
    multibuys: number;
    drops: number;
    tracked: number;
  };
  activePromoFilter: PromoFilter;
  onChangePromoFilter: (filter: PromoFilter) => void;
  activeDietaryFilters: DietaryFilter[];
  onToggleDietary: (tag: DietaryFilter) => void;
  activeSearch: string;
  selectedStoreFilter: StoreId | 'all';
  selectedCategoryFilter: string;
  onClearSearch: () => void;
  onClearStore: () => void;
  onClearCategory: () => void;
  onResetAll: () => void;
}

export function CatalogFilterBar({
  totalProducts,
  filterCounts,
  activePromoFilter,
  onChangePromoFilter,
  activeDietaryFilters,
  onToggleDietary,
  activeSearch,
  selectedStoreFilter,
  selectedCategoryFilter,
  onClearSearch,
  onClearStore,
  onClearCategory,
  onResetAll,
}: CatalogFilterBarProps) {
  const hasAnyActiveFilter = Boolean(
    activeSearch ||
      selectedCategoryFilter !== 'All' ||
      selectedStoreFilter !== 'all' ||
      activePromoFilter !== 'all' ||
      activeDietaryFilters.length > 0
  );

  const chipIdle =
    'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-slate-300 dark:hover:border-slate-600';

  return (
    <>
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-xs font-sans w-full">
        <button
          type="button"
          onClick={() => onChangePromoFilter('all')}
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer border tabular-nums ${
            activePromoFilter === 'all'
              ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 border-slate-950 dark:border-white'
              : chipIdle
          }`}
        >
          All items ({totalProducts})
        </button>

        <button
          type="button"
          onClick={() =>
            onChangePromoFilter(activePromoFilter === 'specials' ? 'all' : 'specials')
          }
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'specials'
              ? 'bg-[#FFE600] text-slate-950 border-amber-300 font-bold'
              : chipIdle
          }`}
        >
          <Tag className="w-3.5 h-3.5 text-amber-600" />
          <span>Specials ({filterCounts.specials})</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangePromoFilter(activePromoFilter === 'multibuys' ? 'all' : 'multibuys')
          }
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'multibuys'
              ? 'bg-slate-950 text-[#FFE600] border-slate-950 font-bold'
              : chipIdle
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>Multi-buys ({filterCounts.multibuys})</span>
        </button>

        <button
          type="button"
          onClick={() => onChangePromoFilter(activePromoFilter === 'drops' ? 'all' : 'drops')}
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'drops'
              ? 'bg-emerald-700 text-white border-emerald-700 font-bold'
              : 'bg-[var(--surface-elevated)] text-emerald-700 dark:text-emerald-400 border-[var(--border-subtle)] hover:border-emerald-300'
          }`}
        >
          <TrendingDown className="w-3.5 h-3.5" />
          <span>Price drops ({filterCounts.drops})</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangePromoFilter(activePromoFilter === 'tracked' ? 'all' : 'tracked')
          }
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'tracked'
              ? 'bg-slate-950 text-[#FFE600] border-slate-950 font-bold'
              : chipIdle
          }`}
        >
          <Bookmark
            className={`w-3.5 h-3.5 ${
              activePromoFilter === 'tracked'
                ? 'fill-[#FFE600] text-[#FFE600]'
                : 'text-[var(--text-secondary)]'
            }`}
          />
          <span>Saved ({filterCounts.tracked})</span>
        </button>

        <span className="w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0" />

        {(
          [
            {
              tag: 'Halaal' as DietaryFilter,
              icon: ShieldCheck,
              activeBg: 'bg-emerald-700 text-white border-emerald-700',
            },
            {
              tag: 'Vegan' as DietaryFilter,
              icon: Leaf,
              activeBg: 'bg-emerald-700 text-white border-emerald-700',
            },
            {
              tag: 'Gluten-Free' as DietaryFilter,
              icon: CheckCircle2,
              activeBg: 'bg-amber-700 text-white border-amber-700',
            },
          ] as const
        ).map(({ tag, icon: Icon, activeBg }) => {
          const isActive = activeDietaryFilters.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => onToggleDietary(tag)}
              aria-pressed={isActive}
              className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border font-sans ${
                isActive ? activeBg : chipIdle
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tag}</span>
            </button>
          );
        })}
      </div>

      {hasAnyActiveFilter && (
        <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-sans">
          {activeSearch && (
            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex items-center gap-1 bg-[#FFE600] text-slate-950 px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>Search: &ldquo;{activeSearch}&rdquo;</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedStoreFilter !== 'all' && (
            <button
              type="button"
              onClick={onClearStore}
              className="inline-flex items-center gap-1 bg-slate-900 text-white px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>
                Store: {RETAILER_THEMES[selectedStoreFilter]?.shortName || selectedStoreFilter}
              </span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedCategoryFilter !== 'All' && (
            <button
              type="button"
              onClick={onClearCategory}
              className="inline-flex items-center gap-1 bg-[var(--surface-muted)] text-[var(--text-primary)] px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>Aisle: {selectedCategoryFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {activePromoFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onChangePromoFilter('all')}
              className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 px-2.5 py-1 rounded-full font-bold cursor-pointer capitalize"
            >
              <span>Filter: {activePromoFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {activeDietaryFilters.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onToggleDietary(tag)}
              className="inline-flex items-center gap-1 bg-emerald-700 text-white px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>{tag}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={onResetAll}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline font-semibold px-1.5 py-1 cursor-pointer"
          >
            Reset all
          </button>
        </div>
      )}
    </>
  );
}
