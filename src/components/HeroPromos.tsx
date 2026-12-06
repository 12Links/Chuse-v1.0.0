import React from 'react';
import { motion } from 'motion/react';
import { StoreId } from '../types';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { TrendingUp, ArrowRight, Tag } from 'lucide-react';
import { SAMSUNG_EASE } from '../lib/motion';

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
  'foodlovers',
];

export default function HeroPromos({
  selectedStore,
  onSelectStore,
  onOpenSpecials,
  onOpenStats,
}: HeroPromosProps) {
  const storePills: Array<{
    id: StoreId | 'all';
    name: string;
    dotColor: string;
  }> = [
    {
      id: 'all',
      name: 'All 7 Stores',
      dotColor: selectedStore === 'all' ? 'bg-[#2189FF]' : 'bg-black dark:bg-white',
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
      };
    }),
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: SAMSUNG_EASE }}
      aria-label="Supermarket showcase and filter"
      className="space-y-2.5 w-full max-w-full font-sans"
    >
      {/* Compact Samsung UX26 Architectural Showcase Banner */}
      <div className="relative overflow-hidden rounded-[22px] bg-[#0B0D12] text-white px-4 sm:px-6 py-4 sm:py-5 border border-white/10">
        {/* Subtle Samsung Electric Blue Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full opacity-35 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #2189FF 0%, #1428A0 48%, transparent 72%)',
          }}
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide uppercase text-[#68AEFF]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2189FF]" />
              South African Grocery Index
            </span>
            <h1 className="text-lg sm:text-2xl font-extrabold font-display tracking-[-0.03em] text-white leading-tight">
              Compare 7 supermarkets before you buy.
            </h1>
            <p className="text-xs text-white/70 leading-relaxed hidden sm:block">
              Real shelf and delivery app prices across Checkers, Pick n Pay, Woolworths, Shoprite,
              SPAR, Boxer, and Food Lover&apos;s Market.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenSpecials && (
              <button
                type="button"
                onClick={onOpenSpecials}
                className="min-h-[38px] px-4 rounded-full bg-white hover:bg-white/90 active:scale-95 text-black font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all duration-200"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Shop Specials</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {onOpenStats && (
              <button
                type="button"
                onClick={onOpenStats}
                className="min-h-[38px] px-4 rounded-full bg-transparent hover:bg-white hover:text-black active:scale-95 text-white border border-white/40 hover:border-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all duration-200"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Price Index</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Samsung UX26 Action Chip Store Filter Bar (2px #2189FF selected border) */}
      <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-full px-2.5 sm:px-3 py-1.5 w-full max-w-full overflow-hidden">
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          <div className="relative flex-1 min-w-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-5">
              <span className="hidden sm:inline-flex items-center text-xs font-semibold text-[var(--text-secondary)] shrink-0 pl-1.5 pr-1 select-none">
                Retailers
              </span>

              {storePills.map((st) => {
                const isSelected = selectedStore === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectStore(st.id)}
                    aria-pressed={isSelected}
                    className={`min-h-[36px] sm:min-h-[34px] px-3.5 rounded-full text-xs whitespace-nowrap transition-all duration-200 active:scale-[0.97] cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
                      isSelected
                        ? 'border-2 border-[#2189FF] bg-[#EEF5FF] dark:bg-[#0C2340] text-black dark:text-white font-bold shadow-[0_0_0_1px_rgba(33,137,255,0.12)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--surface-muted)]/70 text-[var(--text-primary)] font-medium hover:border-[#2189FF]/60 hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${st.dotColor}`} />
                    <span>{st.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[var(--surface-elevated)] via-[var(--surface-elevated)]/80 to-transparent" />
          </div>
        </div>
      </div>
    </motion.section>
  );
}
