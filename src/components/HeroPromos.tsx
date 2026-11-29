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
      name: 'All 7 Supermarkets',
      dotColor: 'bg-slate-900',
      activeClass: 'bg-slate-950 text-white'
    },
    ...CANONICAL_STORE_ORDER.map((storeId) => {
      const theme = RETAILER_THEMES[storeId];
      return {
        id: storeId,
        name: theme.shortName === 'PnP' ? 'Pick n Pay' : theme.shortName === 'Woolies' ? 'Woolworths' : theme.shortName,
        dotColor: theme.dotColor,
        activeClass: `${theme.badgeBg} ${theme.badgeText}`
      };
    })
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 shadow-2xs w-full max-w-full overflow-hidden font-sans">
      <div className="flex items-center justify-between gap-2.5 sm:gap-3 w-full min-w-0">
        {/* Left: Compare Stores label + Branded Retailer Chips */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5 flex-1 min-w-0">
          <span className="text-xs font-bold text-slate-600 shrink-0 font-sans flex items-center gap-1.5 mr-0.5 select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            Compare:
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            {storePills.map((st) => {
              const isSelected = selectedStore === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStore(st.id)}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 font-sans ${
                    isSelected
                      ? `${st.activeClass} font-black shadow-xs ring-1 ring-black/10`
                      : 'bg-slate-50 text-slate-700 border border-slate-200 hover:border-slate-300 hover:text-black hover:bg-slate-100'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dotColor} ${
                      isSelected && st.id !== 'all' ? 'ring-1 ring-white' : ''
                    }`}
                  />
                  <span>{st.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Quick Links (Inflation Index on mobile + Active Specials on desktop) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenStats && (
            <button
              type="button"
              onClick={onOpenStats}
              className="inline-flex md:hidden items-center gap-1 text-[11px] font-bold text-slate-800 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer font-sans"
              title="Open Inflation Index"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
              <span>Index</span>
            </button>
          )}

          {onOpenSpecials && (
            <button
              type="button"
              onClick={onOpenSpecials}
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-bold text-slate-950 hover:text-black shrink-0 px-3 py-1.5 rounded-lg bg-[#FFE600] hover:bg-yellow-400 border border-yellow-400 transition-colors cursor-pointer font-sans shadow-2xs"
            >
              <span>Active Specials</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
