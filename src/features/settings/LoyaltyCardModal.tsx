import React from 'react';
import {
  Camera,
  KeyRound,
  Loader2,
  Mail,
  ScanBarcode,
  Unlink,
  CheckCircle2,
  Sun,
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
  onSubmitLink: (e: React.FormEvent) => void;
  onConfirmOtp: (e: React.FormEvent) => void;
  onUnlink: (key: LoyaltyRetailerKey) => void;
  onClose: () => void;
}

export function LoyaltyCardModal({
  program,
  existingRecord,
  isLinked,
  credentialType,
  setCredentialType,
  identifierInput,
  setIdentifierInput,
  nicknameInput,
  setNicknameInput,
  otpStepActive,
  setOtpStepActive,
  otpInput,
  setOtpInput,
  otpNotice,
  cardError,
  isSavingCard,
  isScanningBarcode,
  scannerStatus,
  scannerVideoRef,
  onStartCameraScan,
  onStopCameraScan,
  onSubmitLink,
  onConfirmOtp,
  onUnlink,
  onClose,
}: LoyaltyCardModalProps) {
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
              {isLinked ? 'Manage linked card' : 'Link card for member specials'}
            </span>
          </div>
        </div>
      }
      bodyClassName="p-4 sm:p-5 space-y-4"
    >
      {isLinked && existingRecord?.barcodeDigits && !otpStepActive && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verified card ready at till
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              {existingRecord.maskedLast4}
            </span>
          </div>
          <LoyaltyBarcodePreview code={existingRecord.barcodeDigits} />
        </div>
      )}

      {!otpStepActive ? (
        <form onSubmit={onSubmitLink} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCredentialType('barcode')}
              className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                credentialType === 'barcode'
                  ? 'bg-slate-950 text-[#FFE600] border-slate-950'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
              }`}
            >
              Card / Mobile No.
            </button>
            <button
              type="button"
              onClick={() => setCredentialType('sa_id')}
              className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                credentialType === 'sa_id'
                  ? 'bg-slate-950 text-[#FFE600] border-slate-950'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
              }`}
            >
              SA ID Number
            </button>
          </div>

          {credentialType === 'barcode' && (
            <div>
              {!isScanningBarcode ? (
                <button
                  type="button"
                  onClick={onStartCameraScan}
                  className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4" />
                  <span>Scan barcode with camera</span>
                </button>
              ) : (
                <div className="space-y-2 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-black">
                  <video
                    ref={scannerVideoRef}
                    className="w-full h-40 object-cover"
                    playsInline
                    muted
                  />
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-950 text-white text-xs">
                    <span className="flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-[#FFE600]" />
                      {scannerStatus || 'Scanning...'}
                    </span>
                    <button
                      type="button"
                      onClick={onStopCameraScan}
                      className="text-xs font-semibold text-amber-300 underline cursor-pointer"
                    >
                      Stop
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              {credentialType === 'sa_id' ? '13-digit SA ID Number' : 'Card Barcode or SA Mobile'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={identifierInput}
              onChange={(e) => setIdentifierInput(e.target.value)}
              placeholder={credentialType === 'sa_id' ? 'e.g. 9501015800084' : program.placeholder}
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900"
              required
            />
            <p className="text-[11px] text-[var(--text-secondary)]">
              {credentialType === 'sa_id'
                ? 'Validated locally and verified by email OTP—never stored in plain text.'
                : program.digitHint}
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
              placeholder="e.g. Household card"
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
              className="flex-1 min-h-[44px] rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] text-slate-950 font-bold text-xs flex items-center justify-center gap-2 border border-amber-300 cursor-pointer disabled:opacity-60"
            >
              {isSavingCard ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Mail className="w-4 h-4" />
              )}
              <span>Send verification code</span>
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
      ) : (
        <form onSubmit={onConfirmOtp} className="space-y-3.5">
          {otpNotice && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              {otpNotice}
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              6-digit email verification code
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full h-12 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-center font-mono text-lg font-bold tracking-[0.35em] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900"
              required
            />
          </div>

          {cardError && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2">
              {cardError}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOtpStepActive(false)}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={isSavingCard}
              className="flex-1 min-h-[44px] rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] text-slate-950 font-bold text-xs flex items-center justify-center gap-2 border border-amber-300 cursor-pointer disabled:opacity-60"
            >
              {isSavingCard ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>Verify &amp; activate card</span>
            </button>
          </div>
        </form>
      )}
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
