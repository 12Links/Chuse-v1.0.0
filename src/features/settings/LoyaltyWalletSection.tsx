import React from 'react';
import { QrCode, Wallet, ShieldCheck, ChevronRight, Link2 } from 'lucide-react';
import type { LoyaltyCardRecord, LoyaltyRetailerKey } from '../../types';
import { StoreBrandLogo } from '../../components/ui/RetailerLogos';
import { LOYALTY_PROGRAMS, type LoyaltyProgramMeta } from './constants';
import { triggerHaptic } from '../../lib/haptics';

interface LoyaltyWalletSectionProps {
  loyaltyCards: Record<LoyaltyRetailerKey, boolean>;
  loyaltyCardDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>;
  onEditCard: (key: LoyaltyRetailerKey) => void;
  onOpenBarcodeSheet: (program: LoyaltyProgramMeta) => void;
  onOpenTillWallet: () => void;
}

export function LoyaltyWalletSection({
  loyaltyCards,
  loyaltyCardDetails,
  onEditCard,
  onOpenBarcodeSheet,
  onOpenTillWallet,
}: LoyaltyWalletSectionProps) {
  const activeCount = Object.values(loyaltyCards).filter(Boolean).length;
  const linkedWithBarcode = LOYALTY_PROGRAMS.filter(
    (p) => loyaltyCards[p.key] && loyaltyCardDetails[p.key]
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--text-primary)] font-display">
            Digital Loyalty Wallet
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Link your rewards cards to see member-only shelf prices and scan them at the till.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--surface-muted)] text-[var(--text-primary)] tabular-nums">
            {activeCount} / {LOYALTY_PROGRAMS.length} linked
          </span>
          {linkedWithBarcode.length > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenTillWallet();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] text-slate-950 font-bold text-xs border border-amber-300 cursor-pointer transition-all active:scale-[0.98]"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Till Wallet</span>
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Wallet-Style Passes — full untruncated titles & retailer-tinted accents */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {LOYALTY_PROGRAMS.map((program) => {
          const isLinked = Boolean(loyaltyCards[program.key]);
          const record = loyaltyCardDetails[program.key];
          const hasScannableBarcode = Boolean(isLinked && record?.barcodeDigits);

          return (
            <div
              key={program.key}
              className={`rounded-xl border border-[var(--border-subtle)] border-l-4 ${program.tintClass} p-3.5 flex flex-col justify-between gap-3 transition-colors`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 p-1.5 shadow-2xs">
                    <StoreBrandLogo storeId={program.storeId} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                      {program.fullTitle}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-tight mt-0.5">
                      {isLinked && record?.maskedLast4
                        ? `${record.nickname ? `${record.nickname} · ` : ''}${record.maskedLast4}`
                        : program.label}
                    </p>
                  </div>
                </div>

                {/* Clear Linked / Not Linked Status Dot */}
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    isLinked
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isLinked ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  <span>{isLinked ? 'Linked' : 'Not linked'}</span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/70">
                {hasScannableBarcode ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenBarcodeSheet(program);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 text-[#FFE600] text-xs font-bold hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Show barcode</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {isLinked ? 'Member pricing active' : 'Add card or mobile number'}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onEditCard(program.key)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)] hover:underline cursor-pointer py-1 px-1.5"
                >
                  {isLinked ? (
                    <>
                      <span>Manage</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Link card</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Calm, plain-English POPIA privacy note */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 py-3 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[var(--text-primary)]">Privacy &amp; POPIA:</span> Your
          ID or card numbers are never stored in plain text or browser storage. Linking a card
          requires a quick 6-digit email code so only you can manage your wallet.
        </p>
      </div>
    </section>
  );
}
