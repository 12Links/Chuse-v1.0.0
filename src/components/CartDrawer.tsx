import React, { useState, useEffect, useMemo } from 'react';
import { Product, BasketItem, StoreId, ChuseReceipt } from '../types';
import { STORES } from '../data/catalog';
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  Share2,
  TrendingDown,
  FileText,
  Copy,
  Check,
  Store,
  Layers,
  MessageSquareText,
  SlidersHorizontal,
  Truck,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { generateReceiptFromBasket } from '../lib/receiptStorage';
import { shareReceiptViaWhatsApp } from '../lib/receiptWhatsApp';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import {
  EXTRA_STORE_TRADEOFF_COST,
  HOUSE_BRAND_SWAPS,
} from '../features/basket/basketUtils';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  basket: BasketItem[];
  products: Product[];
  province?: string;
  updateQuantity: (productId: string, delta: number) => void;
  removeFromBasket: (productId: string) => void;
  clearBasket: () => void;
  onSwapItem?: (oldProductId: string, newProductId: string) => void;
  onOpenReceiptModal?: (receipt: ChuseReceipt) => void;
  onOpenAiWizard?: () => void;
}

export default function CartDrawer({
  isOpen,
  onClose,
  basket,
  products,
  province = 'Gauteng',
  updateQuantity,
  removeFromBasket,
  clearBasket,
  onSwapItem,
  onOpenReceiptModal,
  onOpenAiWizard
}: CartDrawerProps) {
  const [basketViewMode, setBasketViewMode] = useState<'split' | 'singleStore'>('split');
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [excludedStores, setExcludedStores] = useState<StoreId[]>([]);
  const [showStoreControls, setShowStoreControls] = useState(false);
  const [includeTripTradeoff, setIncludeTripTradeoff] = useState(false);

  // Escape-to-close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const toggleExcludeStore = (storeId: StoreId) => {
    setExcludedStores(prev =>
      prev.includes(storeId) ? prev.filter(id => id !== storeId) : [...prev, storeId]
    );
  };

  // Map basket items using allowed (non-excluded) stores
  const basketDetails = useMemo(() => {
    return basket
      .map(item => {
        const product = products.find(p => p.id === item.productId);
        if (!product) return null;

        const validPrices = product.prices.filter(
          pr => pr.inStock && pr.price > 0 && !excludedStores.includes(pr.storeId)
        );
        const sortedPrices = [...validPrices].sort((a, b) => a.price - b.price);
        const bestPrice = sortedPrices[0]?.price || 0;
        const bestStoreId = sortedPrices[0]?.storeId;
        const highestPrice = sortedPrices[sortedPrices.length - 1]?.price || bestPrice;
        const savingsPerUnit = Math.max(0, highestPrice - bestPrice);

        return {
          product,
          quantity: item.quantity,
          bestPrice,
          bestStoreId,
          highestPrice,
          savingsTotal: savingsPerUnit * item.quantity,
          lineTotal: bestPrice * item.quantity
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [basket, products, excludedStores]);

  const totalItemsCount = basketDetails.reduce((acc, item) => acc + item.quantity, 0);
  const totalBestPrice = basketDetails.reduce((acc, item) => acc + item.lineTotal, 0);
  const totalPotentialSavings = basketDetails.reduce((acc, item) => acc + item.savingsTotal, 0);

  // 7-Store Single-Trip Ranking (respecting excludedStores)
  const rankedSingleStores = useMemo(() => {
    const allowedStores = STORES.filter(s => !excludedStores.includes(s.id));
    return allowedStores
      .map(store => {
        let total = 0;
        let count = 0;
        const items: Array<{ product: Product; price: number; quantity: number; lineTotal: number }> = [];

        basketDetails.forEach(item => {
          const pr = item.product.prices.find(
            p => p.storeId === store.id && p.inStock && p.price > 0
          );
          if (pr) {
            total += pr.price * item.quantity;
            count += 1;
            items.push({
              product: item.product,
              price: pr.price,
              quantity: item.quantity,
              lineTotal: pr.price * item.quantity
            });
          }
        });

        return {
          storeId: store.id,
          name: RETAILER_THEMES[store.id]?.name || store.name,
          total,
          count,
          missingCount: Math.max(0, basketDetails.length - count),
          items
        };
      })
      .filter(s => s.count > 0)
      .sort((a, b) => {
        if (a.missingCount !== b.missingCount) return a.missingCount - b.missingCount;
        return a.total - b.total;
      });
  }, [basketDetails, excludedStores]);

  const bestSingleStore = rankedSingleStores[0];

  // Group items by winning store for the split breakdown
  const splitStoreGroups = useMemo(() => {
    const groups: Record<string, { storeId: StoreId; items: typeof basketDetails; subtotal: number }> = {};
    basketDetails.forEach(item => {
      if (!item.bestStoreId) return;
      if (!groups[item.bestStoreId]) {
        groups[item.bestStoreId] = {
          storeId: item.bestStoreId,
          items: [],
          subtotal: 0
        };
      }
      groups[item.bestStoreId].items.push(item);
      groups[item.bestStoreId].subtotal += item.lineTotal;
    });
    return Object.values(groups).sort((a, b) => b.subtotal - a.subtotal);
  }, [basketDetails]);

  const extraStopsCount = Math.max(0, splitStoreGroups.length - 1);
  const splitTripPenalty = includeTripTradeoff ? extraStopsCount * EXTRA_STORE_TRADEOFF_COST : 0;
  const effectiveSplitTotal = totalBestPrice + splitTripPenalty;

  const isSingleStoreComplete = Boolean(
    bestSingleStore && bestSingleStore.missingCount === 0
  );
  const netSplitSavingsVsSingle =
    bestSingleStore && isSingleStoreComplete
      ? bestSingleStore.total - effectiveSplitTotal
      : 0;

  // Smart house-brand swaps available for current items
  const availableSwaps = useMemo(() => {
    return basketDetails
      .map(item => {
        const swapInfo = HOUSE_BRAND_SWAPS[item.product.id];
        if (!swapInfo) return null;
        const targetProd = products.find(p => p.id === swapInfo.targetId);
        if (!targetProd) return null;

        const targetPrices = targetProd.prices
          .filter(p => p.inStock && p.price > 0 && !excludedStores.includes(p.storeId))
          .map(p => p.price);
        if (targetPrices.length === 0) return null;

        const targetCheapest = Math.min(...targetPrices);
        if (targetCheapest >= item.bestPrice) return null;

        const diff = (item.bestPrice - targetCheapest) * item.quantity;
        return {
          currentProduct: item.product,
          targetProduct: targetProd,
          quantity: item.quantity,
          savings: diff,
          reason: swapInfo.reason
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [basketDetails, products, excludedStores]);

  const handleGenerateAndOpenReceipt = () => {
    if (basket.length === 0) return;
    const receipt = generateReceiptFromBasket(basket, products, province);
    onOpenReceiptModal?.(receipt);
  };

  const handleQuickWhatsAppShare = () => {
    if (basket.length === 0) return;
    const receipt = generateReceiptFromBasket(basket, products, province);
    shareReceiptViaWhatsApp(receipt);
  };

  const handleCopyChecklist = async () => {
    if (basketDetails.length === 0) return;

    let text = `CHUSE STORE CHECKLIST • ${province.toUpperCase()}\n`;
    text += `────────────────────────────────────\n\n`;

    if (basketViewMode === 'split') {
      splitStoreGroups.forEach(group => {
        const retailer = RETAILER_THEMES[group.storeId];
        text += `STORE: ${retailer?.name.toUpperCase() || group.storeId.toUpperCase()} (${group.items.length} items • R${group.subtotal.toFixed(2)})\n`;
        group.items.forEach(item => {
          text += `  [ ] ${item.quantity}x ${item.product.name} (${item.product.unit || 'unit'}) — R${item.lineTotal.toFixed(2)}\n`;
        });
        text += `\n`;
      });

      text += `────────────────────────────────────\n`;
      text += `Split Basket Total: R${effectiveSplitTotal.toFixed(2)}${includeTripTradeoff && splitTripPenalty > 0 ? ` (incl. R${splitTripPenalty} extra stop cost)` : ''}\n`;
      if (totalPotentialSavings > 0) {
        text += `You saved R${totalPotentialSavings.toFixed(2)} vs highest retailer!\n`;
      }
    } else if (bestSingleStore) {
      text += `CHEAPEST SINGLE STORE: ${bestSingleStore.name.toUpperCase()}\n`;
      text += `Items: ${bestSingleStore.count}/${basketDetails.length} • Total: R${bestSingleStore.total.toFixed(2)}\n\n`;
      bestSingleStore.items.forEach(item => {
        text += `  [ ] ${item.quantity}x ${item.product.name} — R${item.lineTotal.toFixed(2)}\n`;
      });
    }

    text += `\nCompared live on chuse.`;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedChecklist(true);
      toast.success('Checklist copied to clipboard');
      setTimeout(() => setCopiedChecklist(false), 2500);
    } catch {
      toast.error('Could not copy checklist');
    }
  };

  const vat15 = (effectiveSplitTotal * 0.15) / 1.15;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 transition-opacity"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Shopping Basket Optimizer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 350 }}
            className="fixed top-0 bottom-0 right-0 h-dvh w-full max-w-full sm:max-w-xl bg-[var(--surface-elevated)] shadow-xl z-55 flex flex-col border-l border-[var(--border-subtle)] font-sans pr-safe"
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--surface-studio)] pt-safe">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FFE600] flex items-center justify-center text-black shrink-0 border border-amber-300/60">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[var(--text-primary)] font-display flex items-center gap-2 tracking-tight">
                    My Basket
                    <span className="text-xs bg-slate-200 text-[var(--text-primary)] px-2 py-0.5 rounded-full font-sans font-semibold tabular-nums">
                      {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'}
                    </span>
                  </h3>
                  <span className="text-xs text-[var(--text-secondary)] font-sans block truncate">
                    Compare across 7 supermarkets · {province}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {basketDetails.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowStoreControls(!showStoreControls)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-all active:scale-95 cursor-pointer inline-flex items-center gap-1.5 ${
                      showStoreControls || excludedStores.length > 0
                        ? 'bg-[#FFE600] border-amber-300 text-black'
                        : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                    }`}
                    title="Filter supermarkets & delivery tradeoff"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Stores</span>
                    {excludedStores.length > 0 && (
                      <span className="bg-slate-950 text-white text-[10px] px-1.5 rounded-full tabular-nums">
                        -{excludedStores.length}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="w-11 h-11 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-95 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-all"
                  aria-label="Close Basket"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Store Exclusion & Delivery/Fuel Tradeoff Panel */}
            <AnimatePresence>
              {showStoreControls && basketDetails.length > 0 && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  <div className="p-3.5 space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-bold text-[var(--text-primary)]">
                          Tap a retailer to exclude from optimization:
                        </span>
                        {excludedStores.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExcludedStores([])}
                            className="text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer font-semibold"
                          >
                            Include all
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {STORES.map(st => {
                          const excluded = excludedStores.includes(st.id);
                          const theme = RETAILER_THEMES[st.id];
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => toggleExcludeStore(st.id)}
                              className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                                excluded
                                  ? 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] line-through'
                                  : `${theme.tagColor}`
                              }`}
                            >
                              {theme.shortName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--surface-studio)] border border-[var(--border-subtle)] cursor-pointer">
                      <span className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                        <Truck className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                        <span>
                          Delivery / Fuel Tradeoff{' '}
                          <span className="text-[var(--text-secondary)] font-medium">(+R{EXTRA_STORE_TRADEOFF_COST} per extra stop)</span>
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={includeTripTradeoff}
                        onChange={(e) => setIncludeTripTradeoff(e.target.checked)}
                        className="w-4 h-4 accent-slate-950 cursor-pointer"
                      />
                    </label>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Split Basket vs Single Store Mode Toggle */}
            {basketDetails.length > 0 && (
              <div className="p-3 bg-[var(--surface-muted)] border-b border-[var(--border-subtle)] space-y-2">
                <div className="grid grid-cols-2 p-1 bg-[var(--surface-elevated)] rounded-lg border border-[var(--border-subtle)] shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setBasketViewMode('split')}
                    className={`min-h-[38px] py-2 px-3 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      basketViewMode === 'split'
                        ? 'bg-slate-950 text-white shadow-xs font-extrabold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Split Basket ({splitStoreGroups.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBasketViewMode('singleStore')}
                    className={`min-h-[38px] py-2 px-3 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      basketViewMode === 'singleStore'
                        ? 'bg-slate-950 text-white shadow-xs font-extrabold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>7-Store Ranking</span>
                  </button>
                </div>

                {/* Net Tradeoff Callout */}
                <div className="text-[11px] text-[var(--text-secondary)] font-sans flex items-center justify-between gap-2 px-1">
                  {basketViewMode === 'split' ? (
                    includeTripTradeoff && isSingleStoreComplete && netSplitSavingsVsSingle < 0 ? (
                      <span className="text-amber-800 font-bold flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        With R{splitTripPenalty} extra stop cost, {bestSingleStore.name} is R
                        {Math.abs(netSplitSavingsVsSingle).toFixed(2)} cheaper!
                      </span>
                    ) : (
                      <span className="text-emerald-800 font-bold flex items-center gap-1">
                        <TrendingDown className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        Splits across {splitStoreGroups.length} {splitStoreGroups.length === 1 ? 'store' : 'stores'} — save R
                        {totalPotentialSavings.toFixed(2)} vs highest
                      </span>
                    )
                  ) : bestSingleStore ? (
                    <span>
                      Best 1-stop:{' '}
                      <strong className="text-[var(--text-primary)]">{bestSingleStore.name}</strong>{' '}
                      <span className="tabular-nums">(R{bestSingleStore.total.toFixed(2)} · {bestSingleStore.count}/{basketDetails.length} items)</span>
                    </span>
                  ) : (
                    <span>All stores with stock are excluded</span>
                  )}
                </div>
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 font-sans">
              {basketDetails.length === 0 ? (
                <div className="py-20 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-[var(--surface-muted)] flex items-center justify-center text-[var(--text-secondary)] mx-auto">
                    <ShoppingBag className="w-7 h-7" />
                  </div>
                  <h4 className="text-base font-bold text-[var(--text-primary)] font-sans">
                    Your basket is empty
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto">
                    Add groceries from the catalog to compare prices across all 7 SA supermarkets.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-3 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#FFE600] text-black font-bold text-xs uppercase font-sans cursor-pointer shadow-xs hover:bg-yellow-400 transition-colors"
                  >
                    Start Shopping
                  </button>
                </div>
              ) : (
                <>
                  {/* Contextual AI Budget Coach CTA */}
                  {onOpenAiWizard && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAiWizard();
                      }}
                      className="w-full min-h-[52px] p-3.5 rounded-xl bg-slate-950 hover:bg-slate-900 active:scale-[0.99] text-white border border-slate-800 flex items-center justify-between gap-3 cursor-pointer transition-all group"
                    >
                      <div className="flex items-center gap-3 text-left">
                        <div className="w-9 h-9 rounded-lg bg-[#FFE600] text-black flex items-center justify-center shrink-0">
                          <MessageSquareText className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-white block leading-tight">
                            Find ways to lower this basket
                          </span>
                          <span className="text-[11px] text-slate-300 block mt-0.5">
                            Store-brand swaps, split trips &amp; meal ideas in Rands
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-semibold bg-white/10 text-[#FFE600] px-2.5 py-1 rounded-lg shrink-0 group-hover:bg-[#FFE600] group-hover:text-black transition-colors">
                        Open
                      </span>
                    </button>
                  )}

                  {/* Mode 1: Split Basket View */}
                  {basketViewMode === 'split' ? (
                    splitStoreGroups.length === 0 ? (
                      <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-center gap-2 font-semibold">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>All stores with stock are excluded. Re-enable a retailer in Stores above.</span>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {splitStoreGroups.map((group) => {
                          const retailer = RETAILER_THEMES[group.storeId];
                          return (
                            <div
                              key={group.storeId}
                              className={`rounded-xl border border-[var(--border-subtle)] border-l-4 ${retailer?.borderAccent || 'border-l-slate-900'} overflow-hidden bg-[var(--surface-elevated)]`}
                            >
                              <div className="p-2.5 sm:p-3 bg-[var(--surface-studio)] border-b border-[var(--border-subtle)] flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-[10px] font-sans font-bold uppercase px-2 py-0.5 rounded shadow-2xs ${
                                      retailer?.badgeBg || 'bg-slate-950'
                                    } ${retailer?.badgeText || 'text-white'}`}
                                  >
                                    {retailer?.shortName || group.storeId}
                                  </span>
                                  <span className="text-xs font-bold text-[var(--text-primary)] font-sans">
                                    {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                                  </span>
                                </div>
                                <span className="font-sans font-bold text-xs sm:text-sm text-[var(--text-primary)] tabular-nums">
                                  Subtotal: R{group.subtotal.toFixed(2)}
                                </span>
                              </div>

                              <div className="divide-y divide-[var(--border-subtle)] p-2 space-y-1">
                                {group.items.map((item) => (
                                  <div
                                    key={item.product.id}
                                    className="p-2 flex items-center justify-between gap-3 hover:bg-[var(--surface-studio)] rounded-lg transition-colors"
                                  >
                                    <img
                                      src={item.product.imageUrl || 'https://placehold.co/80x80'}
                                      alt={item.product.name}
                                      className="w-11 h-11 object-contain bg-[var(--surface-studio)] p-1 rounded border border-[var(--border-subtle)] shrink-0"
                                    />

                                    <div className="flex-1 min-w-0">
                                      <h5 className="text-xs font-bold text-[var(--text-primary)] truncate font-sans">
                                        {item.product.name}
                                      </h5>
                                      <div className="flex items-center gap-2 mt-0.5 text-[11px] font-sans">
                                        <span className="font-bold text-[var(--text-primary)] tabular-nums">
                                          R{item.bestPrice.toFixed(2)}
                                        </span>
                                        <span className="text-[10px] text-[var(--text-secondary)] font-sans">
                                          • {item.product.unit}
                                        </span>
                                        {item.savingsTotal > 0 && (
                                          <span className="text-[10px] text-emerald-700 font-bold font-sans tabular-nums">
                                            (Save R{item.savingsTotal.toFixed(2)})
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {/* Stepper + Delete */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <div className="flex items-center border border-[var(--border-subtle)] rounded-lg bg-[var(--surface-studio)]">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (item.quantity <= 1) {
                                              removeFromBasket(item.product.id);
                                            } else {
                                              updateQuantity(item.product.id, -1);
                                            }
                                          }}
                                          className="w-8 h-8 flex items-center justify-center text-[var(--text-secondary)] hover:text-black cursor-pointer"
                                          aria-label={item.quantity <= 1 ? 'Remove item' : 'Decrease quantity'}
                                        >
                                          {item.quantity <= 1 ? (
                                            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                          ) : (
                                            <Minus className="w-3 h-3 stroke-[2.5]" />
                                          )}
                                        </button>
                                        <span className="px-2 font-sans text-xs font-bold text-[var(--text-primary)] tabular-nums">
                                          {item.quantity}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateQuantity(item.product.id, 1)}
                                          className="w-8 h-8 flex items-center justify-center text-[var(--text-secondary)] hover:text-black cursor-pointer"
                                          aria-label="Increase quantity"
                                        >
                                          <Plus className="w-3 h-3 stroke-[2.5]" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : (
                    /* Mode 2: 7-Store Single-Trip Ranking */
                    <div className="space-y-3">
                      {rankedSingleStores.length > 0 ? (
                        <>
                          <div className="space-y-2">
                            {rankedSingleStores.map((st, idx) => {
                              const theme = RETAILER_THEMES[st.storeId];
                              const isWinner = idx === 0;
                              const fillPct = Math.round((st.count / Math.max(basketDetails.length, 1)) * 100);

                              return (
                                <div
                                  key={st.storeId}
                                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                                    isWinner
                                      ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300/30'
                                      : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-black shrink-0 ${
                                        isWinner ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-[var(--text-primary)]'
                                      }`}
                                    >
                                      #{idx + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${theme?.badgeBg} ${theme?.badgeText}`}>
                                          {theme?.shortName || st.storeId}
                                        </span>
                                        {isWinner && (
                                          <span className="text-[9.5px] font-extrabold text-emerald-800 uppercase">
                                            Best 1-Stop
                                          </span>
                                        )}
                                      </div>
                                      <span className="text-[10.5px] text-[var(--text-secondary)] font-semibold block mt-0.5 tabular-nums">
                                        {st.count}/{basketDetails.length} items stocked ({fillPct}%)
                                        {st.missingCount > 0 && (
                                          <span className="text-amber-700 ml-1">· {st.missingCount} OOS</span>
                                        )}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className="text-sm font-black text-[var(--text-primary)] tabular-nums block">
                                      R{st.total.toFixed(2)}
                                    </span>
                                    {isWinner && isSingleStoreComplete && netSplitSavingsVsSingle > 0 && (
                                      <span className="text-[10px] text-amber-700 font-bold tabular-nums">
                                        +R{netSplitSavingsVsSingle.toFixed(2)} vs split
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Winning store item breakdown */}
                          {bestSingleStore && (
                            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-studio)] space-y-2">
                              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] block">
                                {bestSingleStore.name} Item Breakdown
                              </span>
                              <div className="divide-y divide-[var(--border-subtle)]/70">
                                {bestSingleStore.items.map((it) => (
                                  <div key={it.product.id} className="py-1.5 flex items-center justify-between text-xs">
                                    <span className="font-medium text-[var(--text-primary)] truncate pr-3">
                                      {it.quantity}x {it.product.name}
                                    </span>
                                    <span className="font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                                      R{it.lineTotal.toFixed(2)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-studio)] text-center text-xs text-[var(--text-secondary)] font-sans">
                          No included supermarket has stock for your current basket. Re-enable stores above.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Lower-Price House-Brand Swaps */}
                  {availableSwaps.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-[var(--surface-studio)] border border-[var(--border-subtle)] space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-sans font-bold text-[var(--text-primary)] tracking-tight">
                        <TrendingDown className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Lower-price staple swaps</span>
                      </div>
                      <div className="space-y-2">
                        {availableSwaps.map(swap => (
                          <div
                            key={`${swap.currentProduct.id}-${swap.targetProduct.id}`}
                            className="p-3 bg-[var(--surface-elevated)] rounded-lg border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-semibold text-[var(--text-primary)] block font-sans">
                                {swap.targetProduct.name}
                              </span>
                              <span className="text-[11px] text-emerald-700 font-sans font-semibold block whitespace-normal break-words leading-snug mt-0.5 tabular-nums">
                                Save ~R{swap.savings.toFixed(2)} ({swap.reason})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onSwapItem?.(swap.currentProduct.id, swap.targetProduct.id);
                                toast.success(
                                  `Swapped to ${swap.targetProduct.name} — saved ~R${swap.savings.toFixed(2)}`
                                );
                              }}
                              className="min-h-[40px] px-3.5 rounded-lg bg-[#FFE600] hover:bg-[#F5DC00] active:scale-95 text-black font-bold text-xs font-sans cursor-pointer shrink-0 border border-amber-300/80 transition-all"
                            >
                              Swap
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Thermal Till Slip Visualization Box */}
                  <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] overflow-hidden shadow-sm relative">
                    <div className="h-2 receipt-serrated-top bg-[var(--surface-muted)]" />
                    <div className="p-4 font-sans text-xs space-y-2.5">
                      <div className="text-center border-b border-dashed border-[var(--border-strong)] pb-2">
                        <span className="font-bold text-xs uppercase tracking-tight text-[var(--text-primary)] block font-mono">
                          Estimated Till Slip
                        </span>
                        <span className="text-[10px] text-[var(--text-secondary)] font-sans">
                          7-Supermarket Comparison • {province}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-[11px] text-[var(--text-primary)] font-mono">
                        <div className="flex items-center justify-between">
                          <span>Items in Basket:</span>
                          <span className="font-bold text-[var(--text-primary)] tabular-nums">{totalItemsCount}</span>
                        </div>
                        {includeTripTradeoff && splitTripPenalty > 0 && (
                          <div className="flex items-center justify-between text-amber-800">
                            <span>Extra Stop Tradeoff ({extraStopsCount}×R{EXTRA_STORE_TRADEOFF_COST}):</span>
                            <span className="font-bold tabular-nums">+R{splitTripPenalty.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span>Includes 15% VAT:</span>
                          <span className="font-bold text-[var(--text-primary)] tabular-nums">R{vat15.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between border-t border-dashed border-[var(--border-subtle)] pt-1.5 text-xs font-bold text-[var(--text-primary)]">
                          <span>Optimized Split Total:</span>
                          <span className="text-sm font-black text-[var(--text-primary)] tabular-nums">
                            R{effectiveSplitTotal.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {totalPotentialSavings > 0 && (
                        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-center font-sans">
                          <span className="text-xs font-bold text-emerald-800 uppercase tracking-tight block tabular-nums">
                            TOTAL SAVINGS: R{totalPotentialSavings.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-emerald-700 font-sans">
                            Calculated against highest competitor shelf price
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Drawer Footer Actions */}
            {basketDetails.length > 0 && (
              <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--surface-studio)] space-y-2 font-sans pb-safe">
                <button
                  type="button"
                  onClick={handleGenerateAndOpenReceipt}
                  className="w-full min-h-[44px] py-2.5 rounded-lg bg-[#FFE600] hover:bg-yellow-400 text-black font-bold text-xs font-sans flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors border border-yellow-400"
                >
                  <FileText className="w-4 h-4" />
                  <span>Generate Full Till Slip & PDF</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyChecklist}
                    className="min-h-[40px] py-2 px-3 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] text-[var(--text-primary)] font-bold text-xs font-sans flex items-center justify-center gap-1.5 cursor-pointer border border-[var(--border-subtle)] shadow-2xs transition-colors"
                  >
                    {copiedChecklist ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedChecklist ? 'Copied!' : 'Copy Checklist'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleQuickWhatsAppShare}
                    className="min-h-[40px] py-2 px-3 rounded-lg bg-[#25D366] hover:bg-[#20ba59] text-white font-bold text-xs font-sans flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp Share</span>
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 text-[11px] font-sans font-medium">
                  <button
                    type="button"
                    onClick={clearBasket}
                    className="text-[var(--text-secondary)] hover:text-rose-600 underline cursor-pointer py-1"
                  >
                    Clear basket
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-[var(--text-primary)] font-bold hover:underline cursor-pointer py-1"
                  >
                    Continue shopping →
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
