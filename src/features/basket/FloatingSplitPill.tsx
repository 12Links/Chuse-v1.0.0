import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Layers, ChevronRight } from 'lucide-react';
import type { BestSplitSummary } from './basketUtils';
import { triggerHaptic } from '../../lib/haptics';
import { SAMSUNG_EASE } from '../../lib/motion';

interface FloatingSplitPillProps {
  summary: BestSplitSummary;
  hidden?: boolean;
  onOpenCart: () => void;
}

/**
 * Samsung UX26 Floating "Best Split" capsule pill showing exact Rand savings
 * across stores (e.g., Save R142 · 2 stores).
 */
export function FloatingSplitPill({ summary, hidden = false, onOpenCart }: FloatingSplitPillProps) {
  const isVisible = !hidden && summary.itemCount > 0;
  const displaySavings =
    summary.savingsVsSingleStore >= 1
      ? summary.savingsVsSingleStore
      : summary.savingsVsHighest;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: 20, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 20, opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.28, ease: SAMSUNG_EASE }}
          className="fixed bottom-[calc(5.35rem+env(safe-area-inset-bottom,0px))] md:bottom-6 inset-x-0 md:inset-x-auto md:right-6 z-40 flex justify-center md:justify-end px-4 pointer-events-none"
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenCart();
            }}
            className="pointer-events-auto inline-flex items-center gap-2.5 pl-3.5 pr-2.5 min-h-[48px] rounded-full bg-black/92 dark:bg-[#141414]/95 backdrop-blur-xl text-white border border-white/15 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.55)] hover:bg-black active:scale-[0.98] transition-all cursor-pointer max-w-full"
            aria-label="Open basket comparison"
          >
            <span className="w-7 h-7 rounded-full bg-[#FFE600] text-black flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5 stroke-[2.3]" />
            </span>

            <div className="flex items-center gap-2 text-xs font-sans min-w-0">
              {displaySavings >= 1 ? (
                <span className="font-extrabold text-[#FFE600] whitespace-nowrap tabular-nums">
                  Save R{Math.round(displaySavings)}
                </span>
              ) : (
                <span className="font-bold text-white whitespace-nowrap tabular-nums">
                  R{summary.splitTotal.toFixed(2)}
                </span>
              )}
              <span className="text-white/35">·</span>
              <span className="text-white/90 font-semibold whitespace-nowrap tabular-nums">
                {summary.storeCount} {summary.storeCount === 1 ? 'store' : 'stores'}
              </span>
              <span className="hidden sm:inline text-white/35">·</span>
              <span className="hidden sm:inline text-white/70 font-medium whitespace-nowrap tabular-nums">
                {summary.itemCount} {summary.itemCount === 1 ? 'item' : 'items'}
              </span>
            </div>

            <span className="ml-0.5 inline-flex items-center gap-0.5 text-[11px] font-bold text-black bg-white px-3 py-1.5 rounded-full shrink-0">
              <span>Compare</span>
              <ChevronRight className="w-3 h-3 stroke-[2.6]" />
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
