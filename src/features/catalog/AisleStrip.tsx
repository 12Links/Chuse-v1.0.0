import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from 'motion/react';
import { ChevronLeft, ChevronRight, ShoppingBag } from 'lucide-react';
import type { Aisle } from './catalogUtils';

interface AisleStripProps {
  aisles: Aisle[];
  selectedCategory: string;
  onSelectCategory: (id: string) => void;
}

interface AisleDockItemProps {
  aisle: Aisle;
  isSelected: boolean;
  isFailed: boolean;
  mouseX: MotionValue<number>;
  onSelect: () => void;
  onImageError: () => void;
}

function AisleDockItem({
  aisle,
  isSelected,
  isFailed,
  mouseX,
  onSelect,
  onImageError,
}: AisleDockItemProps) {
  const itemRef = useRef<HTMLButtonElement>(null);

  // Compute horizontal distance from cursor to this tile's center
  const distance = useTransform(mouseX, (val) => {
    const bounds = itemRef.current?.getBoundingClientRect();
    if (!bounds || val === Infinity) return 220;
    return val - (bounds.x + bounds.width / 2);
  });

  // Smooth Apple-dock magnification & vertical lift curve as mouse glides through
  const rawScale = useTransform(distance, [-135, -65, 0, 65, 135], [1, 1.06, 1.16, 1.06, 1]);
  const rawY = useTransform(distance, [-135, -65, 0, 65, 135], [0, -2.5, -7, -2.5, 0]);

  const scale = useSpring(rawScale, { mass: 0.14, stiffness: 280, damping: 18 });
  const y = useSpring(rawY, { mass: 0.14, stiffness: 280, damping: 18 });

  return (
    <motion.button
      ref={itemRef}
      type="button"
      onClick={onSelect}
      style={{ scale, y, transformOrigin: 'bottom center' }}
      whileTap={{ scale: 0.95 }}
      className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer focus:outline-none relative hover:z-20"
    >
      <div
        className={`w-15 h-15 md:w-[68px] md:h-[68px] rounded-2xl overflow-hidden flex items-center justify-center transition-shadow duration-200 relative bg-[var(--surface-muted)] ${
          isSelected
            ? 'ring-2 ring-[#0A0A0A] dark:ring-[#FFE600] ring-offset-2 ring-offset-[var(--surface)] shadow-[0_8px_18px_-6px_rgba(0,0,0,0.28)]'
            : 'border border-[var(--border-subtle)] group-hover:border-[var(--border-strong)] group-hover:shadow-[0_12px_22px_-8px_rgba(0,0,0,0.22)]'
        }`}
      >
        {aisle.thumbnail && !isFailed ? (
          <img
            src={aisle.thumbnail}
            alt={aisle.name}
            className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.35,0,0.36,1)] group-hover:scale-105"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={onImageError}
          />
        ) : (
          <div className="w-full h-full bg-[var(--surface-muted)] flex items-center justify-center text-[var(--text-primary)]">
            <ShoppingBag className="w-5 h-5" />
          </div>
        )}
        {/* Subtle Apple glass top rim highlight on hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-200"
          style={{
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
          }}
        />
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
    </motion.button>
  );
}

export function AisleStrip({ aisles, selectedCategory, onSelectCategory }: AisleStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});
  const mouseX = useMotionValue(Infinity);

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
        className="hidden md:flex shrink-0 w-8 h-8 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-95 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer -mt-4"
        title="Scroll aisles left"
        aria-label="Scroll aisles left"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="relative flex-1 min-w-0">
        <div
          ref={scrollRef}
          onMouseMove={(e) => mouseX.set(e.clientX)}
          onMouseLeave={() => mouseX.set(Infinity)}
          className="flex items-end gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar pt-6 -mt-2.5 pb-1.5 px-1 pr-6 md:pr-2 scroll-smooth select-none w-full"
        >
          {aisles.map((aisle) => (
            <AisleDockItem
              key={aisle.id}
              aisle={aisle}
              isSelected={selectedCategory === aisle.id}
              isFailed={Boolean(failedThumbs[aisle.id])}
              mouseX={mouseX}
              onSelect={() => onSelectCategory(aisle.id)}
              onImageError={() =>
                setFailedThumbs((prev) => ({ ...prev, [aisle.id]: true }))
              }
            />
          ))}
        </div>
        <div className="md:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-[var(--surface)] to-transparent" />
      </div>

      <button
        type="button"
        onClick={() => scrollCategories('right')}
        className="hidden md:flex shrink-0 w-8 h-8 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-95 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer -mt-4"
        title="Scroll aisles right"
        aria-label="Scroll aisles right"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
