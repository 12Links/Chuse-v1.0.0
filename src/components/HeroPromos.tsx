import React from 'react';
import { StoreId } from '../types';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { ArrowRight, TrendingUp } from 'lucide-react';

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
  onOpenSpecials,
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
      dotColor: 'bg-slate-900',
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
      className="bg-white border border-slate-200 rounded-xl px-2.5 sm:px-3.5 py-2 w-full max-w-full overflow-hidden font-sans"
    >
      <div className="flex items-center justify-between gap-2 w-full min-w-0">
        {/* Scrollable Store Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
          <span className="hidden sm:inline-flex items-center text-xs font-semibold text-slate-500 shrink-0 pr-1 select-none">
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
                className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5 border shrink-0 ${
                  isSelected
                    ? `${st.activeClass} font-bold`
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950'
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

        {/* Right Quick Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenStats && (
            <button
              type="button"
              onClick={onOpenStats}
              className="inline-flex md:hidden items-center gap-1 text-xs font-semibold text-slate-800 px-3 min-h-[44px] rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-95 border border-slate-200 transition-all cursor-pointer"
              title="Open Price Index"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
              <span>Index</span>
            </button>
          )}

          {onOpenSpecials && (
            <button
              type="button"
              onClick={onOpenSpecials}
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-bold text-slate-950 shrink-0 px-3.5 min-h-[38px] rounded-lg bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] border border-amber-300/80 transition-all cursor-pointer"
            >
              <span>Weekly Specials</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
