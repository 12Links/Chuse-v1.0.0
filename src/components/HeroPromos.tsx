import React from 'react';
import { StoreId } from '../types';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { TrendingUp } from 'lucide-react';

interface HeroPromosProps {
  selectedStore: StoreId | 'all';
  onSelectStore: (store: StoreId | 'all') => void;
  onOpenAiWizard?: () => void;
  onOpenSpecials?: () => void;
  onOpenStats?: () => void;
}

const CANONICAL_STORE_ORDER: StoreId[] = [
  'checkers',
  'pnp',
  'woolworths',
  'shoprite',
  'spar',
  'boxer',
  'foodlovers'
];

export default function HeroPromos({
  selectedStore,
  onSelectStore,
  onOpenStats
}: HeroPromosProps) {
  const storePills: Array<{
    id: StoreId | 'all';
    name: string;
    dotColor: string;
    activeClass: string;
  }> = [
    {
      id: 'all',
      name: 'All 7 Stores',
      dotColor: selectedStore === 'all' ? 'bg-[#FFE600]' : 'bg-slate-900',
      activeClass: 'bg-slate-950 text-white border-slate-950'
    },
    ...CANONICAL_STORE_ORDER.map((storeId) => {
      const theme = RETAILER_THEMES[storeId];
      return {
        id: storeId,
        name:
          theme.shortName === 'PnP'
            ? 'Pick n Pay'
            : theme.shortName === 'Woolies'
              ? 'Woolworths'
              : theme.shortName,
        dotColor: theme.dotColor,
        activeClass: `${theme.badgeBg} ${theme.badgeText} border-transparent`
      };
    })
  ];

  return (
    <section
      aria-label="Filter by supermarket"
      className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl px-2.5 sm:px-3 py-1.5 w-full max-w-full overflow-hidden font-sans"
    >
      <div className="flex items-center justify-between gap-2 w-full min-w-0">
        {/* Scrollable Store Filter Strip with soft right fade */}
        <div className="relative flex-1 min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-5">
            <span className="hidden sm:inline-flex items-center text-xs font-semibold text-[var(--text-secondary)] shrink-0 pr-1 select-none">
              Stores:
            </span>

            {storePills.map((st) => {
              const isSelected = selectedStore === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStore(st.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5 border shrink-0 ${
                    isSelected
                      ? `${st.activeClass} font-bold`
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${st.dotColor} ${
                      isSelected && st.id !== 'all' ? 'ring-1 ring-white/80' : ''
                    }`}
                  />
                  <span>{st.name}</span>
                </button>
              );
            })}
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[var(--surface-elevated)] via-[var(--surface-elevated)]/80 to-transparent" />
        </div>

        {/* Mobile Price Index Shortcut */}
        {onOpenStats && (
          <button
            type="button"
            onClick={onOpenStats}
            className="inline-flex md:hidden items-center gap-1 text-xs font-semibold text-[var(--text-primary)] px-2.5 min-h-[40px] rounded-lg bg-[var(--surface-muted)] active:scale-95 border border-[var(--border-subtle)] transition-all cursor-pointer shrink-0"
            title="Open Price Index"
          >
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Index</span>
          </button>
        )}
      </div>
    </section>
  );
}
