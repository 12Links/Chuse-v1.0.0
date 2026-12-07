import React from 'react';
import { motion } from 'motion/react';
import {
  LayoutGrid,
  Tag,
  ScanBarcode,
  ClipboardList,
  ShoppingBag,
} from 'lucide-react';
import { triggerHaptic } from '../lib/haptics';

interface MobileBottomNavProps {
  activeTab: 'catalog' | 'specials' | 'lists' | 'stats' | 'settings';
  onSelectTab: (tab: 'catalog' | 'specials' | 'lists' | 'stats' | 'settings') => void;
  onOpenCart: () => void;
  onOpenBarcodeScan: () => void;
  basketCount: number;
  basketTotal: number;
}

/**
 * Modern iOS Liquid-Glass Floating Rounded Capsule Dock
 * Detached from the bottom edge with frosted backdrop blur, specular hairline ring,
 * smooth spring-animated active pill, and iOS Home Indicator safe-area clearance.
 */
export function MobileBottomNav({
  activeTab,
  onSelectTab,
  onOpenCart,
  onOpenBarcodeScan,
  basketCount,
  basketTotal,
}: MobileBottomNavProps) {
  const navItems = [
    {
      id: 'catalog' as const,
      label: 'Groceries',
      icon: LayoutGrid,
      onPress: () => {
        onSelectTab('catalog');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      id: 'specials' as const,
      label: 'Specials',
      icon: Tag,
      onPress: () => onSelectTab('specials'),
    },
    {
      id: 'lists' as const,
      label: 'Lists',
      icon: ClipboardList,
      onPress: () => onSelectTab('lists'),
    },
  ];

  return (
    <div
      className="md:hidden fixed inset-x-0 z-40 px-3 pointer-events-none"
      style={{
        bottom:
          'calc(0.75rem + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))',
      }}
    >
      <div className="max-w-[430px] mx-auto flex items-center gap-2 pointer-events-auto">
        {/* Main Floating Liquid-Glass Rounded Pill Dock */}
        <nav
          aria-label="Mobile Navigation"
          className="flex-1 grid grid-cols-4 items-center p-1.5 rounded-full bg-white/80 dark:bg-[#161616]/82 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.14] ring-1 ring-inset ring-white/50 dark:ring-white/[0.08] shadow-[0_14px_40px_-8px_rgba(0,0,0,0.22)] dark:shadow-[0_16px_44px_-8px_rgba(0,0,0,0.85)]"
        >
          {navItems.map(({ id, label, icon: Icon, onPress }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onPress();
                }}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex flex-col items-center justify-center min-h-[48px] rounded-full transition-transform active:scale-95 cursor-pointer select-none"
              >
                {isActive && (
                  <motion.span
                    layoutId="ios-floating-dock-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0.5 rounded-full bg-[#FFE600] shadow-[0_4px_14px_-4px_rgba(255,230,0,0.65)]"
                  />
                )}
                <Icon
                  className={`relative z-10 w-[18px] h-[18px] transition-colors ${
                    isActive
                      ? 'text-black'
                      : 'text-[var(--text-secondary)]'
                  }`}
                  strokeWidth={isActive ? 2.4 : 2}
                />
                <span
                  className={`relative z-10 text-[10px] leading-none mt-1 tracking-tight transition-colors ${
                    isActive
                      ? 'text-black font-bold'
                      : 'text-[var(--text-secondary)] font-medium'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}

          {/* Basket Tab inside Floating Pill */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenCart();
            }}
            className="relative flex flex-col items-center justify-center min-h-[48px] rounded-full transition-transform active:scale-95 cursor-pointer select-none"
            aria-label={
              basketCount > 0
                ? `Open Basket (${basketCount} items, R${Math.round(basketTotal)})`
                : 'Open Basket'
            }
          >
            <span className="relative inline-flex items-center justify-center">
              <ShoppingBag
                className={`w-[18px] h-[18px] ${
                  basketCount > 0
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
                strokeWidth={2.2}
              />
              {basketCount > 0 && (
                <span
                  key={basketCount}
                  className="ux-badge-pop absolute -top-1.5 -right-2.5 bg-[#FFE600] text-black text-[9.5px] font-extrabold rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center tabular-nums border border-black/15"
                >
                  {basketCount}
                </span>
              )}
            </span>
            <span className="text-[10px] leading-none mt-1 font-bold text-[var(--text-primary)] tracking-tight tabular-nums">
              {basketCount === 0 ? 'Basket' : `R${Math.round(basketTotal)}`}
            </span>
          </button>
        </nav>

        {/* Detached Circular iOS Glass Quick-Action Scan Button */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onOpenBarcodeScan();
          }}
          className="w-[56px] h-[56px] rounded-full bg-black dark:bg-[#FFE600] text-[#FFE600] dark:text-black border border-black/15 dark:border-[#FFE600]/40 shadow-[0_14px_36px_-8px_rgba(0,0,0,0.35)] dark:shadow-[0_14px_36px_-6px_rgba(255,230,0,0.35)] flex flex-col items-center justify-center active:scale-90 transition-transform cursor-pointer shrink-0"
          title="Scan barcode"
          aria-label="Scan barcode"
        >
          <ScanBarcode className="w-5 h-5" strokeWidth={2.3} />
          <span className="text-[9px] font-bold leading-none mt-0.5 tracking-tight">Scan</span>
        </button>
      </div>
    </div>
  );
}
