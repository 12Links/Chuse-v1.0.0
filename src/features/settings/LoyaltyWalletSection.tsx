import React, { useMemo } from 'react';
import { QrCode, Wallet, ShieldCheck, ChevronRight, ScanLine, Tag, CloudCheck } from 'lucide-react';
import type { LoyaltyCardRecord, LoyaltyRetailerKey, Product, StoreId } from '../../types';
import { StoreBrandLogo } from '../../components/ui/RetailerLogos';
import { LOYALTY_PROGRAMS, type LoyaltyProgramMeta } from './constants';
import { triggerHaptic } from '../../lib/haptics';

interface LoyaltyWalletSectionProps {
  loyaltyCards: Record<LoyaltyRetailerKey, boolean>;
  loyaltyCardDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>;
  products?: Product[];
  isCloudSynced?: boolean;
  onEditCard: (key: LoyaltyRetailerKey) => void;
  onOpenBarcodeSheet: (program: LoyaltyProgramMeta) => void;
  onOpenTillWallet: () => void;
  onViewStoreSpecials?: (storeId: StoreId) => void;
}

export function LoyaltyWalletSection({
  loyaltyCards,
  loyaltyCardDetails,
  products = [],
  isCloudSynced = false,
  onEditCard,
  onOpenBarcodeSheet,
  onOpenTillWallet,
  onViewStoreSpecials,
}: LoyaltyWalletSectionProps) {
  const activeCount = Object.values(loyaltyCards).filter(Boolean).length;
  const linkedWithBarcode = LOYALTY_PROGRAMS.filter(
    (p) => loyaltyCards[p.key] && loyaltyCardDetails[p.key]
  );

  // Dynamically count active specials & combos per retailer from the live catalog
  const specialsByStore = useMemo(() => {
    const map: Partial<Record<StoreId, number>> = {};
    for (const product of products) {
      if (!Array.isArray(product.prices)) continue;
      for (const pr of product.prices) {
        if (pr.onSpecial) {
          map[pr.storeId] = (map[pr.storeId] || 0) + 1;
        }
      }
    }
    return map;
  }, [products]);

  const totalUnlockedDeals = useMemo(() => {
    return LOYALTY_PROGRAMS.reduce((sum, prog) => {
      if (!loyaltyCards[prog.key]) return sum;
      return sum + (specialsByStore[prog.storeId] || 0);
    }, 0);
  }, [loyaltyCards, specialsByStore]);

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--text-primary)] font-display tracking-tight">
            Loyalty Wallet
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Link your supermarket cards for member shelf pricing and till scanning.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--surface-muted)] text-[var(--text-primary)] tabular-nums">
            {activeCount} of {LOYALTY_PROGRAMS.length} linked
          </span>
          {linkedWithBarcode.length > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenTillWallet();
              }}
              className="ux-btn-accent px-4 py-1.5 min-h-[36px] text-xs cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Till Wallet</span>
            </button>
          )}
        </div>
      </div>

      {/* Calm linked-card status strip */}
      {activeCount > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-secondary)]">
            <Tag className="w-3.5 h-3.5 text-[#059669] dark:text-emerald-400 shrink-0" />
            <span>
              {totalUnlockedDeals > 0 ? (
                <>
                  Member pricing applied to{' '}
                  <strong className="text-[var(--text-primary)]">
                    {totalUnlockedDeals} {totalUnlockedDeals === 1 ? 'special' : 'specials'}
                  </strong>{' '}
                  from your linked {activeCount === 1 ? 'card' : 'cards'}.
                </>
              ) : (
                <>
                  Member pricing is active for your linked {activeCount === 1 ? 'card' : 'cards'}.
                </>
              )}
            </span>
          </div>
          {isCloudSynced && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#059669] dark:text-emerald-400 shrink-0">
              <CloudCheck className="w-3.5 h-3.5" />
              Synced
            </span>
          )}
        </div>
      )}

      {/* Apple Wallet inspired 3D perspective cards: horizontal snap on mobile (260px), symmetrical 2x4 / 4-col grid on desktop */}
      <div className="chuse-3d-viewport flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2 -mx-1 px-1 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:overflow-visible no-scrollbar">
        {LOYALTY_PROGRAMS.map((program) => {
          const isLinked = Boolean(loyaltyCards[program.key]);
          const record = loyaltyCardDetails[program.key];
          const hasScannableBarcode = Boolean(isLinked && record?.barcodeDigits && record.barcodeDigits.length >= 12);
          const storeDeals = specialsByStore[program.storeId] || 0;

          return (
            <div
              key={program.key}
              className="chuse-wallet-card-3d w-[260px] sm:w-auto shrink-0 snap-start rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden flex flex-col justify-between hover:border-[var(--border-strong)]"
            >
              {/* Crisp Retailer Brand Accent Strip */}
              <div
                className="h-1.5 w-full"
                style={{ backgroundColor: program.accentHex }}
                aria-hidden="true"
              />

              <div className="p-4 flex flex-col justify-between gap-4 flex-1">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center shrink-0 p-1.5">
                      <StoreBrandLogo storeId={program.storeId} size="sm" />
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        isLinked
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400'
                          : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isLinked ? 'bg-[#059669] dark:bg-emerald-400' : 'bg-slate-400'
                        }`}
                      />
                      <span>{isLinked ? 'Linked' : 'Not linked'}</span>
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                      {program.fullTitle}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
                      {isLinked && record?.maskedLast4
                        ? `${record.nickname ? `${record.nickname} · ` : ''}${record.maskedLast4}`
                        : isLinked
                          ? 'Member pricing active'
                          : 'Not linked'}
                    </p>
                    {isLinked && storeDeals > 0 && (
                      <div className="mt-2 flex items-center justify-between gap-1 text-[11px] font-semibold text-[#059669] dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-lg px-2 py-1">
                        <span>{storeDeals} {program.label} {storeDeals === 1 ? 'deal' : 'deals'}</span>
                        {onViewStoreSpecials && (
                          <button
                            type="button"
                            onClick={() => onViewStoreSpecials(program.storeId)}
                            className="underline cursor-pointer"
                          >
                            View →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                  {hasScannableBarcode ? (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        onOpenBarcodeSheet(program);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#0D0F12] text-xs font-semibold hover:opacity-90 cursor-pointer transition-opacity"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Show barcode</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        onEditCard(program.key);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer transition-colors"
                    >
                      <ScanLine className="w-3.5 h-3.5" />
                      <span>{isLinked ? 'Add barcode' : 'Link card'}</span>
                    </button>
                  )}

                  {isLinked && (
                    <button
                      type="button"
                      onClick={() => onEditCard(program.key)}
                      className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer py-1 px-1"
                    >
                      <span>Manage</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* 8th Symmetrical Utility Card: Apple Smoked Black Glass Till Wallet */}
        <div className="apple-black-glass chuse-wallet-card-3d w-[260px] sm:w-auto shrink-0 snap-start rounded-2xl overflow-hidden flex flex-col justify-between p-4 text-white">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-[#FFE600]" />
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-[#FFE600] tabular-nums">
                {activeCount} / {LOYALTY_PROGRAMS.length}
              </span>
            </div>
            <div>
              <p className="text-sm font-bold text-white leading-snug font-display">
                Till Barcode Wallet
              </p>
              <p className="text-xs text-white/65 mt-1 leading-relaxed">
                {linkedWithBarcode.length > 0
                  ? 'Flash your linked rewards cards in one tap at checkout.'
                  : 'Link any card to unlock one-tap barcode scanning at checkout.'}
              </p>
            </div>
          </div>

          <div className="pt-3 mt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                if (linkedWithBarcode.length > 0) {
                  onOpenTillWallet();
                } else {
                  onEditCard('checkers');
                }
              }}
              className="w-full min-h-[34px] px-3 py-1.5 rounded-xl bg-[#FFE600] hover:bg-[#F2DA00] text-[#0A0A0A] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{linkedWithBarcode.length > 0 ? 'Open Till Wallet' : 'Link First Card'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Calm one-line Privacy & Sync reassurance */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <ShieldCheck className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Your linked cards stay saved across browser refreshes and sync across your phone and PC when
          signed in. Enter the <strong>12–19 digit card barcode number</strong> so till laser
          scanners read it immediately.
        </p>
      </div>
    </section>
  );
}
