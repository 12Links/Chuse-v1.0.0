import React from 'react';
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

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  onOpenCart,
  onOpenBarcodeScan,
  basketCount,
  basketTotal,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--surface-elevated)]/92 backdrop-blur-xl border-t border-[var(--border-subtle)] px-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.55)]"
      style={{
        paddingBottom:
          'calc(0.4rem + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))',
      }}
    >
      <div className="grid grid-cols-5 items-stretch gap-1 px-2 pt-1.5 max-w-lg mx-auto">
        {/* 1. Groceries */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onSelectTab('catalog');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-current={activeTab === 'catalog' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
            activeTab === 'catalog'
              ? 'text-[var(--text-primary)] font-bold'
              : 'text-[var(--text-secondary)] font-medium'
          }`}
        >
          <span
            className={`h-7 px-3.5 rounded-full inline-flex items-center justify-center transition-all duration-200 ${
              activeTab === 'catalog'
                ? 'bg-[#2189FF] text-white'
                : 'hover:bg-[var(--surface-muted)]'
            }`}
          >
            <LayoutGrid
              className="w-[18px] h-[18px]"
              strokeWidth={activeTab === 'catalog' ? 2.4 : 2}
            />
          </span>
          <span className="text-[10.5px] leading-none mt-1 tracking-tight">Groceries</span>
        </button>

        {/* 2. Specials */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onSelectTab('specials');
          }}
          aria-current={activeTab === 'specials' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
            activeTab === 'specials'
              ? 'text-[var(--text-primary)] font-bold'
              : 'text-[var(--text-secondary)] font-medium'
          }`}
        >
          <span
            className={`h-7 px-3.5 rounded-full inline-flex items-center justify-center transition-all duration-200 ${
              activeTab === 'specials'
                ? 'bg-[#2189FF] text-white'
                : 'hover:bg-[var(--surface-muted)]'
            }`}
          >
            <Tag
              className="w-[18px] h-[18px]"
              strokeWidth={activeTab === 'specials' ? 2.4 : 2}
            />
          </span>
          <span className="text-[10.5px] leading-none mt-1 tracking-tight">Specials</span>
        </button>

        {/* 3. Barcode Scanner */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onOpenBarcodeScan();
          }}
          className="flex flex-col items-center justify-center min-h-[50px] py-1 rounded-2xl transition-transform active:scale-95 cursor-pointer"
          title="Scan barcode"
          aria-label="Scan barcode"
        >
          <span className="h-7 px-4 rounded-full bg-black dark:bg-white text-white dark:text-black inline-flex items-center justify-center shadow-xs">
            <ScanBarcode className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </span>
          <span className="text-[10.5px] leading-none mt-1 font-semibold tracking-tight text-[var(--text-primary)]">
            Scan
          </span>
        </button>

        {/* 4. Shopping Lists */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onSelectTab('lists');
          }}
          aria-current={activeTab === 'lists' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 rounded-2xl transition-all duration-200 active:scale-95 cursor-pointer ${
            activeTab === 'lists'
              ? 'text-[var(--text-primary)] font-bold'
              : 'text-[var(--text-secondary)] font-medium'
          }`}
        >
          <span
            className={`h-7 px-3.5 rounded-full inline-flex items-center justify-center transition-all duration-200 ${
              activeTab === 'lists'
                ? 'bg-[#2189FF] text-white'
                : 'hover:bg-[var(--surface-muted)]'
            }`}
          >
            <ClipboardList
              className="w-[18px] h-[18px]"
              strokeWidth={activeTab === 'lists' ? 2.4 : 2}
            />
          </span>
          <span className="text-[10.5px] leading-none mt-1 tracking-tight">Lists</span>
        </button>

        {/* 5. Basket */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            onOpenCart();
          }}
          className="flex flex-col items-center justify-center min-h-[50px] py-1 rounded-2xl transition-transform active:scale-95 cursor-pointer relative"
          aria-label={
            basketCount > 0
              ? `Open Basket (${basketCount} items, R${Math.round(basketTotal)})`
              : 'Open Basket'
          }
        >
          <span className="relative h-7 inline-flex items-center justify-center">
            <span
              className={`h-7 px-3 rounded-full inline-flex items-center justify-center transition-all duration-200 ${
                basketCount > 0
                  ? 'bg-black dark:bg-white text-white dark:text-black'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <ShoppingBag className="w-[18px] h-[18px]" strokeWidth={2.2} />
            </span>
            {basketCount > 0 && (
              <span
                key={basketCount}
                className="ux-badge-pop absolute -top-1 -right-1.5 bg-[#2189FF] text-white text-[9.5px] font-bold rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center tabular-nums"
              >
                {basketCount}
              </span>
            )}
          </span>
          <span className="text-[10.5px] leading-none mt-1 font-bold text-[var(--text-primary)] tracking-tight tabular-nums">
            {basketCount === 0 ? 'Basket' : `R${Math.round(basketTotal)}`}
          </span>
        </button>
      </div>
    </nav>
  );
}
