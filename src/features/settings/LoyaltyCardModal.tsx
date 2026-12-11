import React, { useRef } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  ScanBarcode,
  Unlink,
  CheckCircle2,
  Sun,
  Keyboard,
} from 'lucide-react';
import type { LoyaltyCardRecord, LoyaltyRetailerKey } from '../../types';
import { StoreBrandLogo } from '../../components/ui/RetailerLogos';
import { ResponsiveModal } from '../../components/ui/responsive-modal';
import { LoyaltyBarcodePreview } from './LoyaltyBarcodePreview';
import type { LoyaltyProgramMeta } from './constants';

interface LoyaltyCardModalProps {
  program: LoyaltyProgramMeta | null;
  existingRecord?: LoyaltyCardRecord;
  isLinked: boolean;
  credentialType: 'barcode' | 'sa_id';
  setCredentialType: (val: 'barcode' | 'sa_id') => void;
  identifierInput: string;
  setIdentifierInput: (val: string) => void;
  nicknameInput: string;
  setNicknameInput: (val: string) => void;
  otpStepActive: boolean;
  setOtpStepActive: (val: boolean) => void;
  otpInput: string;
  setOtpInput: (val: string) => void;
  otpNotice: string;
  cardError: string;
  isSavingCard: boolean;
  isScanningBarcode: boolean;
  scannerStatus: string;
  scannerVideoRef: React.RefObject<HTMLVideoElement | null>;
  onStartCameraScan: () => void;
  onStopCameraScan: () => void;
  onScanImageFile?: (file: File) => void;
  onSubmitLink: (e: React.FormEvent) => void;
  onConfirmOtp: (e: React.FormEvent) => void;
  onUnlink: (key: LoyaltyRetailerKey) => void;
  onClose: () => void;
}

export function LoyaltyCardModal({
  program,
  existingRecord,
  isLinked,
  identifierInput,
  setIdentifierInput,
  nicknameInput,
  setNicknameInput,
  cardError,
  isSavingCard,
  isScanningBarcode,
  scannerStatus,
  scannerVideoRef,
  onStartCameraScan,
  onStopCameraScan,
  onScanImageFile,
  onSubmitLink,
  onUnlink,
  onClose,
}: LoyaltyCardModalProps) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  if (!program) return null;

  return (
    <ResponsiveModal
      open={Boolean(program)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidthClass="sm:max-w-md"
      title={
        <div className="flex items-center gap-2.5">
          <StoreBrandLogo storeId={program.storeId} size="sm" />
          <div>
            <span className="block text-sm font-bold text-[var(--text-primary)]">
              {program.fullTitle}
            </span>
            <span className="block text-[11px] font-normal text-[var(--text-secondary)]">
              {isLinked ? 'Manage linked rewards card' : 'Scan your physical card or app screenshot'}
            </span>
          </div>
        </div>
      }
      bodyClassName="p-4 sm:p-5 space-y-4"
    >
      {isLinked && existingRecord?.barcodeDigits && existingRecord.barcodeDigits.length >= 8 && !isScanningBarcode && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#059669] dark:text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Ready to scan at till
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              {existingRecord.maskedLast4}
            </span>
          </div>
          <LoyaltyBarcodePreview code={existingRecord.barcodeDigits} />
        </div>
      )}

      <div className="space-y-2.5">
        {!isScanningBarcode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onStartCameraScan}
              className="py-3 px-3.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#0D0F12] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer hover:opacity-90 transition-opacity shadow-xs"
            >
              <ScanBarcode className="w-4 h-4 text-[#FFE600] dark:text-[#0D0F12]" />
              <span>Scan Card Barcode</span>
            </button>

            {onScanImageFile && (
              <>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="py-3 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Scan Screenshot</span>
                </button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onScanImageFile(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </>
            )}
          </div>
        ) : (
          <div className="relative rounded-2xl overflow-hidden border-2 border-[#FFE600] bg-black shadow-md">
            <video
              ref={scannerVideoRef}
              className="w-full h-52 object-cover"
              playsInline
              muted
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6">
              <div className="w-full h-24 rounded-xl border-2 border-[#FFE600]/90 bg-[#FFE600]/5 flex items-center justify-center">
                <div className="w-11/12 h-0.5 bg-red-500/90 shadow-[0_0_8px_rgba(239,68,68,0.9)] animate-pulse" />
              </div>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-950/95 text-white text-xs">
              <span className="flex items-center gap-1.5 font-medium">
                <Camera className="w-3.5 h-3.5 text-[#FFE600] shrink-0" />
                <span>{scannerStatus || 'Align barcode inside the box...'}</span>
              </span>
              <button
                type="button"
                onClick={onStopCameraScan}
                className="text-xs font-bold text-[#FFE600] hover:underline cursor-pointer shrink-0 ml-2"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-[var(--border-subtle)]" />
        <span className="shrink mx-3 text-[11px] font-medium text-[var(--text-secondary)] inline-flex items-center gap-1">
          <Keyboard className="w-3 h-3" />
          or type barcode number
        </span>
        <div className="flex-grow border-t border-[var(--border-subtle)]" />
      </div>

      <form onSubmit={onSubmitLink} className="space-y-3.5">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--text-primary)]">
            {program.storeName} Card Barcode Number
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={identifierInput}
            onChange={(e) => setIdentifierInput(e.target.value)}
            placeholder={program.placeholder}
            className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900"
            required
          />
          <p className="text-[11px] text-[var(--text-secondary)]">
            {program.digitHint} — automatically filled when you scan above.
          </p>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--text-primary)]">
            Card label (optional)
          </label>
          <input
            type="text"
            value={nicknameInput}
            onChange={(e) => setNicknameInput(e.target.value)}
            placeholder="e.g. My Smart Shopper"
            maxLength={40}
            className="w-full h-10 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {cardError && (
          <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2">
            {cardError}
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={isSavingCard}
            className="ux-btn-accent flex-1 min-h-[44px] text-xs cursor-pointer disabled:opacity-60"
          >
            {isSavingCard ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>Save Card &amp; Unlock Specials</span>
          </button>

          {isLinked && (
            <button
              type="button"
              disabled={isSavingCard}
              onClick={() => onUnlink(program.key)}
              className="min-h-[44px] px-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>Unlink</span>
            </button>
          )}
        </div>
      </form>
    </ResponsiveModal>
  );
}

interface SingleBarcodeSheetProps {
  program: LoyaltyProgramMeta | null;
  record?: LoyaltyCardRecord;
  onClose: () => void;
}

export function SingleBarcodeSheet({ program, record, onClose }: SingleBarcodeSheetProps) {
  if (!program || !record?.barcodeDigits) return null;

  return (
    <ResponsiveModal
      open={Boolean(program)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidthClass="sm:max-w-md"
      title={
        <div className="flex items-center gap-2.5">
          <StoreBrandLogo storeId={program.storeId} size="sm" />
          <div>
            <span className="block text-sm font-bold text-[var(--text-primary)]">
              {program.fullTitle}
            </span>
            <span className="block text-[11px] font-normal text-[var(--text-secondary)]">
              Hold up to the till scanner
            </span>
          </div>
        </div>
      }
      bodyClassName="p-5 space-y-4"
    >
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
        <Sun className="w-3.5 h-3.5 shrink-0" />
        <span>Tip: Turn screen brightness up for faster scanning at the till.</span>
      </div>

      <LoyaltyBarcodePreview code={record.barcodeDigits} large />

      {record.nickname && (
        <p className="text-center text-xs text-[var(--text-secondary)]">
          {record.nickname} · {record.maskedLast4}
        </p>
      )}
    </ResponsiveModal>
  );
}
