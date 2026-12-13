import React from 'react';
import { Sun, Wallet } from 'lucide-react';
import type { LoyaltyCardRecord, LoyaltyRetailerKey } from '../../types';
import { StoreBrandLogo } from '../../components/ui/RetailerLogos';
import { ResponsiveModal } from '../../components/ui/responsive-modal';
import { LoyaltyBarcodePreview } from './LoyaltyBarcodePreview';
import type { LoyaltyProgramMeta } from './constants';

interface TillWalletModalProps {
  open: boolean;
  onClose: () => void;
  programs: LoyaltyProgramMeta[];
  loyaltyCardDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>;
}

export function TillWalletModal({
  open,
  onClose,
  programs,
  loyaltyCardDetails,
}: TillWalletModalProps) {
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      maxWidthClass="sm:max-w-lg"
      title={
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[var(--text-primary)]" />
          <span>Till Barcode Wallet</span>
        </div>
      }
      description="Screen stays awake while open so the cashier can scan your rewards card."
      bodyClassName="p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
        <Sun className="w-4 h-4 shrink-0" />
        <span>Increase phone brightness for instant scanning at checkout.</span>
      </div>

      {programs.length === 0 ? (
        <p className="text-center text-xs text-[var(--text-secondary)] py-8">
          No linked loyalty barcodes yet. Link a card in your Loyalty Wallet to scan it at the till.
        </p>
      ) : (
        <div className="space-y-4">
          {programs.map((program) => {
            const record = loyaltyCardDetails[program.key];
            return (
              <div
                key={program.key}
                className={`rounded-2xl border border-[var(--border-subtle)] border-l-4 ${program.tintClass} p-4 space-y-3`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <StoreBrandLogo storeId={program.storeId} size="sm" />
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        {program.fullTitle}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {record?.nickname ? `${record.nickname} · ` : ''}
                        {record?.maskedLast4 || program.label}
                      </p>
                    </div>
                  </div>
                </div>

                {record?.barcodeDigits ? (
                  <LoyaltyBarcodePreview code={record.barcodeDigits} retailerId={program.key} large />
                ) : (
                  <p className="text-xs text-[var(--text-secondary)] bg-[var(--surface-elevated)] rounded-xl p-3 border border-[var(--border-subtle)]">
                    Linked via {record?.credentialType === 'sa_id' ? 'SA ID number' : 'mobile number'}{' '}
                    ({record?.maskedLast4}). Give your number to the cashier at checkout.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </ResponsiveModal>
  );
}
