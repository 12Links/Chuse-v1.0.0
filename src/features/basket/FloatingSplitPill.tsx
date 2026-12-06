import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Layers, ChevronRight } from 'lucide-react';
import type { BestSplitSummary } from './basketUtils';
import { triggerHaptic } from '../../lib/haptics';

interface FloatingSplitPillProps {
  summary: BestSplitSummary;
  hidden?: boolean;
  onOpenCart: () => void;
}

/**
 * Sticky floating "Best Split" summary pill visible when the user has items
 * in their basket, surfacing exact Rand savings across stores (e.g. Save R142 · 2 stores).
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
          initial={{ y: 24, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 24, opacity: 0, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 inset-x-0 md:inset-x-auto md:right-6 z-40 flex justify-center md:justify-end px-4 pointer-events-none"
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenCart();
            }}
            className="pointer-events-auto inline-flex items-center gap-2.5 pl-3.5 pr-3 min-h-[46px] rounded-full bg-slate-950/95 dark:bg-slate-900/95 backdrop-blur-md text-white border border-slate-700/80 shadow-xl hover:bg-slate-900 active:scale-[0.98] transition-all cursor-pointer max-w-full"
            aria-label="Open basket comparison"
          >
            <span className="w-7 h-7 rounded-full bg-[#FFE600] text-slate-950 flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5 stroke-[2.4]" />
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
              <span className="text-slate-400">·</span>
              <span className="text-slate-200 font-semibold whitespace-nowrap tabular-nums">
                {summary.storeCount} {summary.storeCount === 1 ? 'store' : 'stores'}
              </span>
              <span className="hidden sm:inline text-slate-400">·</span>
              <span className="hidden sm:inline text-slate-300 font-medium whitespace-nowrap tabular-nums">
                {summary.itemCount} {summary.itemCount === 1 ? 'item' : 'items'}
              </span>
            </div>

            <span className="ml-0.5 inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-950 bg-[#FFE600] px-2.5 py-1 rounded-full shrink-0">
              <span>Compare</span>
              <ChevronRight className="w-3 h-3 stroke-[2.6]" />
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
