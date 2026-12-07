import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ShoppingBag } from 'lucide-react';
import type { Aisle } from './catalogUtils';

interface AisleStripProps {
  aisles: Aisle[];
  selectedCategory: string;
  onSelectCategory: (id: string) => void;
}

export function AisleStrip({ aisles, selectedCategory, onSelectCategory }: AisleStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});

  const scrollCategories = (direction: 'left' | 'right') => {
    scrollRef.current?.scrollBy({
      left: direction === 'left' ? -240 : 240,
      behavior: 'smooth',
    });
  };

  return (
    <div className="relative flex items-center gap-1.5 w-full max-w-full">
      <button
        type="button"
        onClick={() => scrollCategories('left')}
        className="hidden md:flex shrink-0 w-8 h-8 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-slate-300 active:scale-95 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer -mt-4"
        title="Scroll aisles left"
        aria-label="Scroll aisles left"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="relative flex-1 min-w-0">
        <div
          ref={scrollRef}
          className="flex items-start gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar py-0.5 pr-6 md:pr-0 scroll-smooth select-none w-full"
        >
          {aisles.map((aisle) => {
            const isSelected = selectedCategory === aisle.id;
            const isFailed = Boolean(failedThumbs[aisle.id]);

            return (
              <button
                key={aisle.id}
                type="button"
                onClick={() => onSelectCategory(aisle.id)}
                className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer focus:outline-none active:scale-[0.97] transition-transform"
              >
                <div
                  className={`w-16 h-16 md:w-[74px] md:h-[74px] rounded-[20px] overflow-hidden flex items-center justify-center transition-all duration-200 relative bg-[var(--surface-studio)] ${
                    isSelected
                      ? 'ring-2 ring-[#E5C800] dark:ring-[#FFE600] ring-offset-2 ring-offset-[var(--surface)]'
                      : 'border border-[var(--border-subtle)] group-hover:border-[#E5C800]'
                  }`}
                >
                  {aisle.thumbnail && !isFailed ? (
                    <img
                      src={aisle.thumbnail}
                      alt={aisle.name}
                      className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.35,0,0.36,1)] group-hover:scale-108"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedThumbs((prev) => ({ ...prev, [aisle.id]: true }))
                      }
                    />
                  ) : (
                    <div className="w-full h-full bg-[#FFFBE6] dark:bg-[#2A2400] flex items-center justify-center text-[#9A7B00] dark:text-[#FFE600]">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                  )}
                </div>

                <span
                  className={`text-[11px] sm:text-xs text-center leading-tight whitespace-nowrap transition-colors font-sans ${
                    isSelected
                      ? 'font-bold text-[var(--text-primary)]'
                      : 'font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                  }`}
                >
                  {aisle.name}
                </span>
              </button>
            );
          })}
        </div>
        <div className="md:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-[var(--surface)] to-transparent" />
      </div>

      <button
        type="button"
        onClick={() => scrollCategories('right')}
        className="hidden md:flex shrink-0 w-8 h-8 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-slate-300 active:scale-95 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer -mt-4"
        title="Scroll aisles right"
        aria-label="Scroll aisles right"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
