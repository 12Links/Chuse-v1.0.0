import React from 'react';
import {
  LayoutGrid,
  Tag,
  ScanBarcode,
  ClipboardList,
  ShoppingBag
} from 'lucide-react';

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
  basketTotal
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-safe shadow-[0_-2px_12px_rgba(15,23,42,0.05)]"
      style={{
        paddingBottom: 'calc(0.4rem + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))'
      }}
    >
      <div className="grid grid-cols-5 items-stretch gap-1 px-2 pt-1.5 max-w-lg mx-auto">
        {/* 1. Groceries */}
        <button
          type="button"
          onClick={() => {
            onSelectTab('catalog');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-current={activeTab === 'catalog' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 rounded-xl transition-colors active:scale-95 cursor-pointer ${
            activeTab === 'catalog'
              ? 'text-slate-950 font-bold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <span
            className={`h-7 px-3 rounded-full inline-flex items-center justify-center transition-colors ${
              activeTab === 'catalog' ? 'bg-slate-950 text-[#FFE600]' : ''
            }`}
          >
            <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={activeTab === 'catalog' ? 2.4 : 2} />
          </span>
          <span className="text-[10.5px] leading-none mt-1 tracking-tight">Groceries</span>
        </button>

        {/* 2. Specials */}
        <button
          type="button"
          onClick={() => onSelectTab('specials')}
          aria-current={activeTab === 'specials' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 rounded-xl transition-colors active:scale-95 cursor-pointer ${
            activeTab === 'specials'
              ? 'text-slate-950 font-bold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <span
            className={`h-7 px-3 rounded-full inline-flex items-center justify-center transition-colors ${
              activeTab === 'specials' ? 'bg-slate-950 text-[#FFE600]' : ''
            }`}
          >
            <Tag className="w-[18px] h-[18px]" strokeWidth={activeTab === 'specials' ? 2.4 : 2} />
          </span>
          <span className="text-[10.5px] leading-none mt-1 tracking-tight">Specials</span>
        </button>

        {/* 3. Barcode Scanner (aligned to exact same label baseline as all tabs) */}
        <button
          type="button"
          onClick={onOpenBarcodeScan}
          className="flex flex-col items-center justify-center min-h-[50px] py-1 rounded-xl transition-transform active:scale-95 cursor-pointer"
          title="Scan barcode"
          aria-label="Scan barcode"
        >
          <span className="h-7 px-3.5 rounded-full bg-slate-950 text-[#FFE600] inline-flex items-center justify-center shadow-2xs">
            <ScanBarcode className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </span>
          <span className="text-[10.5px] leading-none mt-1 font-semibold tracking-tight text-slate-800">
            Scan
          </span>
        </button>

        {/* 4. Shopping Lists */}
        <button
          type="button"
          onClick={() => onSelectTab('lists')}
          aria-current={activeTab === 'lists' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 rounded-xl transition-colors active:scale-95 cursor-pointer ${
            activeTab === 'lists'
              ? 'text-slate-950 font-bold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <span
            className={`h-7 px-3 rounded-full inline-flex items-center justify-center transition-colors ${
              activeTab === 'lists' ? 'bg-slate-950 text-[#FFE600]' : ''
            }`}
          >
            <ClipboardList className="w-[18px] h-[18px]" strokeWidth={activeTab === 'lists' ? 2.4 : 2} />
          </span>
          <span className="text-[10.5px] leading-none mt-1 tracking-tight">Lists</span>
        </button>

        {/* 5. Basket */}
        <button
          type="button"
          onClick={onOpenCart}
          className="flex flex-col items-center justify-center min-h-[50px] py-1 rounded-xl transition-transform active:scale-95 cursor-pointer relative"
          aria-label={
            basketCount > 0
              ? `Open Basket (${basketCount} items, R${Math.round(basketTotal)})`
              : 'Open Basket'
          }
        >
          <span className="relative h-7 inline-flex items-center justify-center">
            <span
              className={`h-7 px-2.5 rounded-full inline-flex items-center justify-center transition-colors ${
                basketCount > 0
                  ? 'bg-[#FFE600] text-slate-950 border border-amber-300/70'
                  : 'text-slate-500'
              }`}
            >
              <ShoppingBag className="w-[18px] h-[18px]" strokeWidth={2.2} />
            </span>
            {basketCount > 0 && (
              <span className="absolute -top-1 -right-1.5 bg-slate-950 text-white text-[9.5px] font-bold rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center tabular-nums">
                {basketCount}
              </span>
            )}
          </span>
          <span className="text-[10.5px] leading-none mt-1 font-bold text-slate-900 tracking-tight tabular-nums">
            {basketCount === 0 ? 'Basket' : `R${Math.round(basketTotal)}`}
          </span>
        </button>
      </div>
    </nav>
  );
}
