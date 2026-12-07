import React, { useState } from 'react';
import { ChuseReceipt } from '../types';
import { shareReceiptViaWhatsApp, getWhatsAppReceiptText } from '../lib/receiptWhatsApp';
import { downloadReceiptPdf } from '../lib/receiptPdf';
import { Share2, Download, Copy, Check, FileText, HardDrive } from 'lucide-react';
import { ResponsiveModal } from './ui/responsive-modal';

interface ReceiptModalProps {
  receipt: ChuseReceipt | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ReceiptModal({ receipt, isOpen, onClose }: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  if (!receipt) return null;

  const dateFormatted = new Date(receipt.createdAt).toLocaleString('en-ZA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handleCopyText = () => {
    const text = getWhatsAppReceiptText(receipt);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadPdf = () => {
    setIsDownloadingPdf(true);
    try {
      downloadReceiptPdf(receipt);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      alert('Could not generate PDF. Please try again.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidthClass="sm:max-w-md"
      title={
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[var(--text-primary)]" />
          <span>Estimated Till Slip</span>
        </div>
      }
      bodyClassName="p-4 sm:p-5 bg-[var(--surface-muted)] flex flex-col items-center"
      footer={
        <div className="space-y-2 font-sans">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => shareReceiptViaWhatsApp(receipt)}
              className="min-h-[44px] px-3 rounded-xl bg-[#25D366] hover:bg-[#20ba59] active:scale-[0.98] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <Share2 className="w-4 h-4" />
              <span>Share WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="min-h-[44px] px-3 rounded-xl bg-slate-950 hover:bg-slate-800 active:scale-[0.98] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <Download className="w-4 h-4" />
              <span>{isDownloadingPdf ? 'Generating...' : 'Download PDF'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyText}
            className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] active:scale-[0.99] text-[var(--text-primary)] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  Copied till slip to clipboard
                </span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Copy text breakdown</span>
              </>
            )}
          </button>
        </div>
      }
    >
      {/* Authentic Paper Till Slip */}
      <div className="w-full max-w-sm bg-[#FAF9F5] text-slate-900 rounded-[2px] p-5 shadow-md border border-slate-300 font-sans text-xs relative">
        <div className="text-center border-b border-dashed border-slate-400 pb-3 mb-3">
          <span className="text-xl font-black font-sans tracking-tight block">
            chuse<span className="text-[#FFE600]">.</span>
          </span>
          <span className="text-xs text-slate-600 font-semibold block mt-0.5">
            Estimated Till Slip &amp; Price Breakdown
          </span>
        </div>

        <div className="space-y-0.5 text-[10.5px] border-b border-dashed border-slate-400 pb-2.5 mb-3">
          <div className="flex justify-between text-slate-600">
            <span>REF:</span>
            <span className="font-bold text-slate-900 tabular-nums">{receipt.invoiceNumber}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>DATE:</span>
            <span className="tabular-nums">{dateFormatted}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>REGION:</span>
            <span className="font-bold">{receipt.province.toUpperCase()}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>STORAGE:</span>
            <span className="text-emerald-700 font-bold">Saved on this device</span>
          </div>
        </div>

        <div className="space-y-3 border-b border-dashed border-slate-400 pb-3 mb-3">
          {receipt.storeGroups.map((group) => (
            <div key={group.storeId} className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-800 bg-slate-200/70 px-1.5 py-0.5 rounded-[2px]">
                <span>{group.storeName}</span>
                <span className="tabular-nums">{group.items.length} items</span>
              </div>

              {group.items.map((it) => (
                <div
                  key={it.productId}
                  className="flex justify-between items-baseline text-[11px] pl-1"
                >
                  <span className="truncate pr-2 text-slate-700">
                    {it.quantity}x {it.productName}
                  </span>
                  <span className="font-bold shrink-0 tabular-nums">
                    R{it.lineTotal.toFixed(2)}
                  </span>
                </div>
              ))}

              <div className="flex justify-between text-[10px] text-slate-600 font-bold pt-0.5 border-t border-dotted border-slate-300 tabular-nums">
                <span className="pl-1">Store Subtotal:</span>
                <span>R{group.subtotal.toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1 text-xs pt-1 tabular-nums">
          <div className="flex justify-between text-slate-600 text-[11px]">
            <span>Total Items:</span>
            <span>{receipt.totalItemCount}</span>
          </div>

          {receipt.singleStoreBaselineTotal > receipt.optimizedTotal && (
            <div className="flex justify-between text-slate-500 text-[11px]">
              <span>Single-Store Baseline:</span>
              <span>R{receipt.singleStoreBaselineTotal.toFixed(2)}</span>
            </div>
          )}

          <div className="flex justify-between font-black text-sm pt-1 border-t border-slate-300 text-slate-950">
            <span>SPLIT TOTAL:</span>
            <span>R{receipt.optimizedTotal.toFixed(2)}</span>
          </div>

          {receipt.totalSavings > 0 && (
            <div className="mt-2 pt-1.5 border-t border-slate-900 bg-[#FFE600] text-black p-2 rounded-[2px] font-black text-xs flex justify-between items-center">
              <span>ESTIMATED SAVINGS:</span>
              <span>
                R{receipt.totalSavings.toFixed(2)} ({receipt.savingsPercentage}%)
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-dashed border-slate-400 text-center space-y-1">
          <div className="text-[10px] tracking-widest font-black">
            ||| | |||| || | |||| ||| |||| | ||| ||
          </div>
          <div className="text-[8.5px] text-slate-400 tracking-wider">* {receipt.id} *</div>
          <div className="text-[8.5px] text-slate-500 uppercase">
            chuse. · South African Grocery Comparison
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] font-sans">
        <HardDrive className="w-3.5 h-3.5 opacity-70" />
        <span>Saved locally on this device</span>
      </div>
    </ResponsiveModal>
  );
}
