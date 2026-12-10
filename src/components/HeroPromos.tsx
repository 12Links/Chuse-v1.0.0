import React, { useState } from 'react';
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
  // Subtle pointer-reactive 3D parallax offset (degrees)
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      x: Number((-ny * 6).toFixed(2)),
      y: Number((nx * 8).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  const storePills: Array<{
    id: StoreId | 'all';
    name: string;
    dotColor: string;
  }> = [
    {
      id: 'all',
      name: 'All 7 Stores',
      dotColor: selectedStore === 'all' ? 'bg-[#FFD600]' : 'bg-[#111827] dark:bg-white',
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
      {/* Hero Banner with Apple Smoked Black Glass & Natural Yellow 3D Price Stack */}
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="apple-black-glass overflow-hidden rounded-3xl text-white px-5 sm:px-7 py-5 sm:py-6"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left Editorial Copy + Actions */}
          <div className="space-y-2.5 max-w-xl">
            <span className="inline-block text-[11px] font-bold tracking-[0.08em] uppercase text-[#FFE600]">
              South African Grocery Index
            </span>
            <h1 className="text-xl sm:text-[28px] font-extrabold font-display tracking-[-0.03em] text-white leading-[1.14]">
              Compare 7 supermarkets before you buy.
            </h1>
            <p className="text-xs sm:text-[13px] text-white/65 leading-relaxed hidden sm:block max-w-lg">
              Real shelf and delivery app prices across Checkers, Pick n Pay, Woolworths, Shoprite,
              SPAR, Boxer, and Food Lover&apos;s Market.
            </p>

            <div className="flex items-center gap-2.5 pt-1">
              {onOpenSpecials && (
                <button
                  type="button"
                  onClick={onOpenSpecials}
                  className="min-h-[38px] px-4 rounded-full bg-[#FFE600] hover:bg-[#F2DA00] active:scale-95 text-[#0A0A0A] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all duration-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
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
                  className="min-h-[38px] px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.15] active:scale-95 text-white border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all duration-200"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Price Index</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Interactive 3D Perspective Price Comparison Stack (lg+) */}
          <div
            aria-hidden="true"
            className="hidden lg:block chuse-3d-viewport relative w-[370px] xl:w-[410px] h-[182px] shrink-0 select-none"
          >
            <div
              className="chuse-3d-stage relative w-full h-full transition-transform duration-300 ease-out"
              style={{
                transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              }}
            >
              {/* Back Card: Woolworths (Apple Dark Glass — top price row fully clear) */}
              <div
                className="apple-dark-glass-card absolute right-1 top-0 w-[264px] h-[82px] rounded-2xl px-4 py-3 transition-transform duration-300"
                style={{
                  transform: 'translateZ(-42px) rotateX(10deg) rotateY(-18deg) rotateZ(-3.5deg)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9.5px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-black/70 text-white border border-white/15">
                    Woolworths
                  </span>
                  <span className="text-xs font-bold text-white/90 tabular-nums">R41.99</span>
                </div>
              </div>

              {/* Mid Card: Pick n Pay (Apple Dark Glass — top price row fully clear) */}
              <div
                className="apple-dark-glass-card absolute right-8 top-9 w-[268px] h-[86px] rounded-2xl px-4 py-3 transition-transform duration-300"
                style={{
                  transform: 'translateZ(0px) rotateX(8deg) rotateY(-15deg) rotateZ(-1.5deg)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9.5px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-[#0B2B6B] text-white">
                    Pick n Pay
                  </span>
                  <span className="text-xs font-bold text-white tabular-nums">R38.99</span>
                </div>
              </div>

              {/* Front Hero Card: Checkers Best Price */}
              <div
                className="absolute left-0 bottom-0 w-[282px] rounded-2xl bg-white border border-[#E5E7EB] px-4 py-3.5 shadow-[0_22px_40px_-12px_rgba(0,0,0,0.7)] transition-transform duration-300"
                style={{
                  transform: 'translateZ(48px) rotateX(5deg) rotateY(-12deg) rotateZ(1deg)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9.5px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-[#007A78] text-white">
                    Checkers
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFE600] text-[#0A0A0A] tabular-nums">
                    Save R7.00 (-17%)
                  </span>
                </div>
                <p className="text-xs font-bold text-[#0A0A0A] font-display mt-2 truncate">
                  Clover Full Cream Milk 2L
                </p>
                <div className="flex items-baseline justify-between gap-2 mt-1.5">
                  <span className="text-[11px] font-semibold text-[#059669] tabular-nums">
                    R17.50 / L · Best Price
                  </span>
                  <span className="text-lg font-extrabold text-[#0A0A0A] font-display tracking-tight tabular-nums leading-none">
                    R34.99
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Calm Retailer Filter Bar */}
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
                    className={`min-h-[34px] px-3.5 rounded-full text-xs whitespace-nowrap transition-colors active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5 shrink-0 border ${
                      isSelected
                        ? 'bg-[#111827] dark:bg-white text-white dark:text-[#0D0F12] border-[#111827] dark:border-white font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)] font-medium hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]/60'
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
