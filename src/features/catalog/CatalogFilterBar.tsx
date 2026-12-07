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
    'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[#E5C800]';
  const chipSelectedYellow =
    'border-2 border-[#E5C800] dark:border-[#FFE600] bg-[#FFFBE6] dark:bg-[#2A2400] text-black dark:text-white font-bold';

  return (
    <>
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-xs font-sans w-full">
        <button
          type="button"
          onClick={() => onChangePromoFilter('all')}
          className={`min-h-[36px] sm:min-h-[34px] px-3.5 rounded-full font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.97] cursor-pointer border tabular-nums ${
            activePromoFilter === 'all'
              ? 'bg-black dark:bg-white text-white dark:text-black border-black dark:border-white'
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
          className={`min-h-[36px] sm:min-h-[34px] px-3.5 rounded-full font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'specials' ? chipSelectedYellow : chipIdle
          }`}
        >
          <Tag className="w-3.5 h-3.5 text-[#9A7B00] dark:text-[#FFE600]" />
          <span>Specials ({filterCounts.specials})</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangePromoFilter(activePromoFilter === 'multibuys' ? 'all' : 'multibuys')
          }
          className={`min-h-[36px] sm:min-h-[34px] px-3.5 rounded-full font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'multibuys' ? chipSelectedYellow : chipIdle
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>Multi-buys ({filterCounts.multibuys})</span>
        </button>

        <button
          type="button"
          onClick={() => onChangePromoFilter(activePromoFilter === 'drops' ? 'all' : 'drops')}
          className={`min-h-[36px] sm:min-h-[34px] px-3.5 rounded-full font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'drops' ? chipSelectedYellow : chipIdle
          }`}
        >
          <TrendingDown className="w-3.5 h-3.5 text-[#9A7B00] dark:text-[#FFE600]" />
          <span>Price drops ({filterCounts.drops})</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangePromoFilter(activePromoFilter === 'tracked' ? 'all' : 'tracked')
          }
          className={`min-h-[36px] sm:min-h-[34px] px-3.5 rounded-full font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center gap-1.5 border tabular-nums ${
            activePromoFilter === 'tracked' ? chipSelectedYellow : chipIdle
          }`}
        >
          <Bookmark
            className={`w-3.5 h-3.5 ${
              activePromoFilter === 'tracked'
                ? 'fill-[#FFE600] text-[#9A7B00] dark:text-[#FFE600]'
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
              activeBg: chipSelectedYellow,
            },
            {
              tag: 'Vegan' as DietaryFilter,
              icon: Leaf,
              activeBg: chipSelectedYellow,
            },
            {
              tag: 'Gluten-Free' as DietaryFilter,
              icon: CheckCircle2,
              activeBg: chipSelectedYellow,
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
              className={`min-h-[36px] sm:min-h-[34px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center gap-1.5 border font-sans ${
                isActive ? activeBg : chipIdle
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#9A7B00] dark:text-[#FFE600]' : ''}`} />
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
              className="inline-flex items-center gap-1 bg-[#FFE600] text-black px-3 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>Search: &ldquo;{activeSearch}&rdquo;</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedStoreFilter !== 'all' && (
            <button
              type="button"
              onClick={onClearStore}
              className="inline-flex items-center gap-1 bg-black dark:bg-white text-white dark:text-black px-3 py-1 rounded-full font-bold cursor-pointer"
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
              className="inline-flex items-center gap-1 bg-[var(--surface-muted)] text-[var(--text-primary)] px-3 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>Aisle: {selectedCategoryFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {activePromoFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onChangePromoFilter('all')}
              className="inline-flex items-center gap-1 bg-[#FFFBE6] dark:bg-[#2A2400] text-[#856800] dark:text-[#FFE600] px-3 py-1 rounded-full font-bold cursor-pointer capitalize"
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
              className="inline-flex items-center gap-1 bg-[#FFE600] text-black px-3 py-1 rounded-full font-bold cursor-pointer"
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
