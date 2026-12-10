import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { BestSplitSummary } from './basketUtils';
import { triggerHaptic } from '../../lib/haptics';
import { SAMSUNG_EASE } from '../../lib/motion';

interface FloatingSplitPillProps {
  summary: BestSplitSummary;
  hidden?: boolean;
  onOpenCart: () => void;
}

/**
 * Sticky Floating Basket Pill above mobile bottom nav:
 * Dark charcoal floating bar (#111827) with Rand savings in Chuse Yellow (#FFD600)
 * and a primary #FFD600 pill CTA ("Compare Split →").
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
          transition={{ duration: 0.25, ease: SAMSUNG_EASE }}
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 inset-x-0 md:inset-x-auto md:right-6 z-40 flex justify-center md:justify-end px-3 sm:px-4 pointer-events-none"
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenCart();
            }}
            className="apple-dark-glass-pill pointer-events-auto w-full max-w-[420px] md:w-auto inline-flex items-center justify-between gap-3 pl-4 pr-2 py-2 min-h-[52px] rounded-full text-white active:scale-[0.985] transition-all cursor-pointer"
            aria-label="Compare basket split across supermarkets"
          >
            <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-sans min-w-0 truncate tabular-nums">
              <span className="font-semibold text-white shrink-0">
                {summary.itemCount} {summary.itemCount === 1 ? 'item' : 'items'}
              </span>
              <span className="text-white/35 shrink-0">·</span>
              {displaySavings >= 1 ? (
                <span className="truncate">
                  <strong className="font-bold text-[#FFE600]">
                    Save R{Math.round(displaySavings)}
                  </strong>
                  <span className="text-white/80 font-medium">
                    {' '}
                    across {summary.storeCount} {summary.storeCount === 1 ? 'store' : 'stores'}
                  </span>
                </span>
              ) : (
                <span className="truncate text-white/90 font-medium">
                  <strong className="font-bold text-white">R{summary.splitTotal.toFixed(2)}</strong>
                  {' '}
                  across {summary.storeCount} {summary.storeCount === 1 ? 'store' : 'stores'}
                </span>
              )}
            </div>

            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A0A0A] bg-[#FFE600] hover:bg-[#F2DA00] px-3.5 py-2 rounded-full shrink-0 whitespace-nowrap">
              Compare Split →
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
