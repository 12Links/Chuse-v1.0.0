import React from 'react';
import { Product, StapleTimingAnalysis } from '../types';
import {
  Bookmark,
  BookmarkCheck,
  Calendar,
  Clock,
  Lightbulb
} from 'lucide-react';

interface StapleTimingSectionProps {
  product: Product;
  analysis: StapleTimingAnalysis;
  isTracked: boolean;
  onToggleTrack: (productId: string) => void;
}

export const StapleTimingSection: React.FC<StapleTimingSectionProps> = ({
  product,
  analysis,
  isTracked,
  onToggleTrack
}) => {
  const {
    status,
    badgeLabel,
    headline,
    explanation,
    currentBestPrice,
    bestStoreName,
    thirtyDayMin,
    thirtyDayAvg,
    thirtyDayMax,
    diffFromAvgPercent,
    recommendedAction,
    flyerCycleNote,
    isStaple
  } = analysis;

  return (
    <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-3.5 font-sans">
      {/* Header & Status Pill */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <Clock className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {isStaple ? 'Best time to buy' : '30-day price check'}
            </span>
          </div>
          <h4 className="text-sm font-bold text-[var(--text-primary)] tracking-tight">
            {headline}
          </h4>
        </div>

        <span
          className={`shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${
            status === 'buy'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : status === 'fair'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              status === 'buy'
                ? 'bg-emerald-600'
                : status === 'fair'
                  ? 'bg-amber-500'
                  : 'bg-red-600'
            }`}
          />
          {badgeLabel}
        </span>
      </div>

      {/* 3-Segment Timing Gauge */}
      <div>
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1.5">
          <span className="font-medium">Price position</span>
          <span className="font-semibold text-[var(--text-primary)]">
            {status === 'buy'
              ? 'Good time to stock up'
              : status === 'fair'
                ? 'Normal shelf price'
                : 'Above recent average'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <div
            className={`py-2 px-2 rounded-lg text-center border transition-colors ${
              status === 'wait'
                ? 'bg-red-50 border-red-300 text-red-800 font-bold'
                : 'bg-[var(--surface-studio)] border-[var(--border-subtle)] text-[var(--text-secondary)] font-medium'
            }`}
          >
            <span className="text-xs block">Wait</span>
            <span className="text-[10px] opacity-80 hidden sm:inline">Near peak</span>
          </div>

          <div
            className={`py-2 px-2 rounded-lg text-center border transition-colors ${
              status === 'fair'
                ? 'bg-amber-50 border-amber-300 text-amber-900 font-bold'
                : 'bg-[var(--surface-studio)] border-[var(--border-subtle)] text-[var(--text-secondary)] font-medium'
            }`}
          >
            <span className="text-xs block">Fair</span>
            <span className="text-[10px] opacity-80 hidden sm:inline">Average price</span>
          </div>

          <div
            className={`py-2 px-2 rounded-lg text-center border transition-colors ${
              status === 'buy'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                : 'bg-[var(--surface-studio)] border-[var(--border-subtle)] text-[var(--text-secondary)] font-medium'
            }`}
          >
            <span className="text-xs block">Buy now</span>
            <span className="text-[10px] opacity-80 hidden sm:inline">30-day low</span>
          </div>
        </div>
      </div>

      {/* 4-Metric Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2.5 rounded-lg bg-[var(--surface-studio)] border border-[var(--border-subtle)]">
          <span className="text-[11px] text-[var(--text-secondary)] block">Lowest today</span>
          <span className="text-sm font-bold text-[var(--text-primary)] block tabular-nums mt-0.5">
            R{currentBestPrice.toFixed(2)}
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] truncate block">{bestStoreName}</span>
        </div>

        <div className="p-2.5 rounded-lg bg-[var(--surface-studio)] border border-[var(--border-subtle)]">
          <span className="text-[11px] text-[var(--text-secondary)] block">30-day low</span>
          <span className="text-sm font-bold text-emerald-700 block tabular-nums mt-0.5">
            R{thirtyDayMin.toFixed(2)}
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] block">Best recorded</span>
        </div>

        <div className="p-2.5 rounded-lg bg-[var(--surface-studio)] border border-[var(--border-subtle)]">
          <span className="text-[11px] text-[var(--text-secondary)] block">30-day avg</span>
          <span className="text-sm font-bold text-[var(--text-primary)] block tabular-nums mt-0.5">
            R{thirtyDayAvg.toFixed(2)}
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] block tabular-nums">
            {diffFromAvgPercent < 0 ? `${diffFromAvgPercent}% below` : `+${diffFromAvgPercent}% above`}
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-[var(--surface-studio)] border border-[var(--border-subtle)]">
          <span className="text-[11px] text-[var(--text-secondary)] block">30-day high</span>
          <span className="text-sm font-bold text-[var(--text-primary)] block tabular-nums mt-0.5">
            R{thirtyDayMax.toFixed(2)}
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] block">Highest seen</span>
        </div>
      </div>

      {/* Summary & Advice */}
      <div className="p-3 bg-[var(--surface-studio)] rounded-lg border border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-primary)]">
        <p className="leading-relaxed">{explanation}</p>
        <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
          <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>{recommendedAction}</span>
        </p>
      </div>

      {/* Promo Cycle Note */}
      <div className="flex items-start gap-2.5 p-3 bg-amber-50/60 border border-amber-200/80 rounded-lg text-xs text-amber-950">
        <Calendar className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="leading-snug">
          <span className="font-semibold block text-amber-950">Weekly flyer cycle</span>
          <span className="text-amber-900/90">{flyerCycleNote}</span>
        </div>
      </div>

      {/* Watchlist Toggle */}
      <button
        type="button"
        onClick={() => onToggleTrack(product.id)}
        className={`w-full min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer border ${
          isTracked
            ? 'bg-slate-950 text-[#FFE600] border-slate-950 hover:bg-slate-800'
            : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--surface-studio)]'
        }`}
      >
        {isTracked ? (
          <>
            <BookmarkCheck className="w-4 h-4 text-[#FFE600]" />
            <span>Saved to tracked staples</span>
          </>
        ) : (
          <>
            <Bookmark className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>Track staple for price drops</span>
          </>
        )}
      </button>
    </div>
  );
};
