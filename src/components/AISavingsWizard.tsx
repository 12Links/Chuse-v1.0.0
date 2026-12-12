import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Send,
  Bot,
  User,
  AlertCircle,
  ArrowRight,
  ShoppingBag,
  CreditCard,
  MapPin,
  Layers,
  Tag,
  Utensils,
  Sparkles,
} from 'lucide-react';
import { Product, BasketItem, UserProfile } from '../types';
import { SAMSUNG_EASE } from '../lib/motion';
import { ChuseLogo } from './ui/ChuseLogo';
import { fetchApi } from '../lib/api';

interface AISavingsWizardProps {
  products: Product[];
  basket: BasketItem[];
  user: UserProfile | null | undefined;
  onAuthRequest: () => void;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
}

const LOYALTY_DISPLAY: Record<string, string> = {
  checkers: 'Checkers Xtra Savings',
  pnp: 'Smart Shopper',
  woolworths: 'WRewards',
  shoprite: 'Shoprite Xtra Savings',
  spar: 'SPAR Rewards',
  foodlovers: "Food Lover's Fresh Society",
  boxer: 'Boxer Rewards',
};

export default function AISavingsWizard({
  products,
  basket,
  user,
  onAuthRequest,
}: AISavingsWizardProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heroTilt, setHeroTilt] = useState({ x: 0, y: 0 });
  const [guestMessageCount, setGuestMessageCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('guest_ai_wizard_messages');
      const parsed = saved ? parseInt(saved, 10) : 0;
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });

  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const basketDetails = useMemo(() => {
    return basket
      .map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return null;
        return {
          productId: prod.id,
          name: prod.name,
          unit: prod.unit,
          category: prod.category,
          quantity: item.quantity,
          prices: prod.prices.map((pr) => ({
            storeId: pr.storeId,
            price: pr.price,
            onSpecial: pr.onSpecial,
            inStock: pr.inStock,
          })),
        };
      })
      .filter(Boolean);
  }, [basket, products]);

  // Quick estimated spread savings for the 3D header card
  const basketSummaryStats = useMemo(() => {
    let minSum = 0;
    let maxSum = 0;
    let totalUnits = 0;
    for (const item of basketDetails) {
      if (!item) continue;
      totalUnits += item.quantity;
      const valid = item.prices.filter((p) => p.inStock && p.price > 0).map((p) => p.price);
      if (valid.length > 0) {
        minSum += Math.min(...valid) * item.quantity;
        maxSum += Math.max(...valid) * item.quantity;
      }
    }
    return {
      totalUnits,
      minSum,
      savingsSpread: Math.max(0, maxSum - minSum),
    };
  }, [basketDetails]);

  const activeCards = useMemo(() => {
    if (!user?.loyaltyCards) return [];
    return Object.entries(user.loyaltyCards)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([slug]) => ({
        id: slug,
        label: LOYALTY_DISPLAY[slug] || slug,
      }));
  }, [user]);

  useEffect(() => {
    const welcomeText = `**chuse. Basket & Meal Planner**

I compare your list across **Checkers, Pick n Pay, Woolworths, Shoprite, SPAR, Food Lover's Market, and Boxer** to lower your grocery bill in Rands.

${
  basketDetails.length > 0
    ? `You have **${basketSummaryStats.totalUnits} item(s)** ready in your basket. Pick a quick prompt on the right, or ask for store splits, house-brand swaps, and budget meal ideas.`
    : 'Your basket is empty. Add staples like bread, milk, or eggs from the catalog, or ask for everyday price comparisons and budget meal ideas.'
}`;

    setMessages((prev) => {
      if (prev.length === 0) {
        return [
          {
            id: 'welcome-msg',
            role: 'assistant',
            text: welcomeText,
            timestamp: new Date(),
          },
        ];
      }
      if (prev.length === 1 && prev[0].id === 'welcome-msg' && prev[0].text !== welcomeText) {
        return [{ ...prev[0], text: welcomeText }];
      }
      return prev;
    });
  }, [basketDetails.length, basketSummaryStats.totalUnits]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isLoading]);

  const handleHeroMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({
      x: Number((-ny * 6).toFixed(2)),
      y: Number((nx * 8).toFixed(2)),
    });
  };

  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || isLoading) return;

    if (!user && guestMessageCount >= 5) {
      onAuthRequest();
      setMessages((prev) => {
        const lastMsg = prev[prev.length - 1];
        if (lastMsg?.id.startsWith('assistant-limit-')) return prev;
        return [
          ...prev,
          {
            id: `assistant-limit-${Date.now()}`,
            role: 'assistant',
            text: `**You've used your 5 free guest messages.**\n\nSign in or create a free **chuse.** account for unlimited basket help, saved loyalty cards, and price-drop alerts.`,
            timestamp: new Date(),
          },
        ];
      });
      return;
    }

    setError(null);
    const userMsgId = `user-${Date.now()}`;
    const newMessages: Message[] = [
      ...messages,
      {
        id: userMsgId,
        role: 'user',
        text: textToSend,
        timestamp: new Date(),
      },
    ];

    setMessages(newMessages);
    setInputText('');
    setIsLoading(true);

    try {
      const history = newMessages
        .filter(
          (m) =>
            m.id !== 'welcome-msg' &&
            !m.id.startsWith('assistant-limit-') &&
            m.id !== userMsgId
        )
        .map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          text: m.text,
        }));

      let activeProvince = user?.preferredStoreLocation || 'Gauteng';
      try {
        const storedFulfillment = localStorage.getItem('sa_fulfillment_settings');
        if (storedFulfillment) {
          const parsed = JSON.parse(storedFulfillment);
          if (parsed?.province) {
            activeProvince = parsed.suburb
              ? `${parsed.suburb}, ${parsed.province}`
              : parsed.province;
          }
        }
      } catch {
        // Ignore storage read errors
      }

      const requestPayload = {
        message: textToSend,
        basket: basketDetails,
        loyaltyCards: user?.loyaltyCards || {},
        province: activeProvince,
        history,
      };

      let data: any = null;

      try {
        const pyRes = await fetchApi('/api/py/ai-wizard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestPayload),
        });
        if (pyRes.ok && pyRes.headers.get('content-type')?.includes('application/json')) {
          data = await pyRes.json();
        }
      } catch {
        data = null;
      }

      // Fall back to Node /api/ai/chat if Python endpoint failed or returned deterministic fallback
      if (!data || data.source !== 'gemini') {
        try {
          const nodeRes = await fetchApi('/api/ai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestPayload),
          });
          if (nodeRes.ok && nodeRes.headers.get('content-type')?.includes('application/json')) {
            const nodeData = await nodeRes.json();
            if (!data || nodeData?.source === 'gemini') {
              data = nodeData;
            }
          }
        } catch {
          // Keep any deterministic reply already obtained from Python endpoint
        }
      }

      if (!data) {
        throw new Error('Could not reach Basket Planner right now. Please try again shortly.');
      }
      const replyText =
        data.reply || data.text || data.response || 'No savings recommendation returned.';

      if (!user) {
        setGuestMessageCount((prev) => {
          const next = prev + 1;
          try {
            localStorage.setItem('guest_ai_wizard_messages', next.toString());
          } catch {
            // Ignore storage quota / private mode errors
          }
          return next;
        });
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: new Date(),
        },
      ]);
    } catch (err: any) {
      console.error(err);
      setError(
        err.message || 'Failed to receive savings response. Please check your connection.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const quickPrompts = [
    {
      icon: Layers,
      label: 'Split basket for max savings',
      prompt:
        'Analyze my current basket and split it across Checkers, Woolworths, Pick n Pay, Shoprite, SPAR, Food Lover’s Market, and Boxer so I pay the absolute minimum ZAR total.',
    },
    {
      icon: Tag,
      label: 'Suggest house-brand swaps',
      prompt:
        'Look at the items in my basket and suggest equivalent South African house-brand alternatives (PnP No Name, Checkers Housebrand, Shoprite Ritebrand, SPAR Brand, Boxer) and estimate my total ZAR savings.',
    },
    {
      icon: Utensils,
      label: 'Budget SA dinner ideas',
      prompt:
        'Based on my current basket, suggest a practical, budget-friendly South African dinner recipe and list any missing pantry staples with estimated store prices.',
    },
    {
      icon: Sparkles,
      label: 'Cheapest bread, milk & eggs',
      prompt:
        'Compare current prices across all 7 South African supermarkets (including Boxer and Food Lover’s Market) for everyday essentials like Sasko bread, Clover milk, and large eggs.',
    },
  ];

  const parseBold = (content: string) => {
    const boldRegex = /\*\*(.*?)\*\*/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = boldRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        parts.push(content.substring(lastIndex, match.index));
      }
      parts.push(
        <strong key={match.index} className="font-bold text-[var(--text-primary)]">
          {match[1]}
        </strong>
      );
      lastIndex = boldRegex.lastIndex;
    }

    if (lastIndex < content.length) {
      parts.push(content.substring(lastIndex));
    }

    return parts.length > 0 ? parts : content;
  };

  const formatText = (text: string) => {
    return text.split('\n').map((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) return <div key={idx} className="h-1.5" />;

      if (trimmed.startsWith('###')) {
        return (
          <h4
            key={idx}
            className="text-xs font-bold text-[var(--text-primary)] mt-3.5 mb-1 uppercase tracking-wider"
          >
            {parseBold(trimmed.replace(/^###\s*/, ''))}
          </h4>
        );
      }
      if (trimmed.startsWith('##')) {
        return (
          <h3
            key={idx}
            className="text-sm font-bold text-[var(--text-primary)] mt-4 mb-1.5 border-b border-[var(--border-subtle)] pb-1"
          >
            {parseBold(trimmed.replace(/^##\s*/, ''))}
          </h3>
        );
      }
      if (trimmed.startsWith('#')) {
        return (
          <h2
            key={idx}
            className="text-base font-bold text-[var(--text-primary)] mt-4 mb-1.5 border-b border-[var(--border-subtle)] pb-1"
          >
            {parseBold(trimmed.replace(/^#\s*/, ''))}
          </h2>
        );
      }

      if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
        return (
          <div key={idx} className="flex items-start gap-2 my-1.5 pl-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FFD600] shrink-0 mt-1.5" />
            <div className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
              {parseBold(trimmed.substring(2))}
            </div>
          </div>
        );
      }

      const numMatch = trimmed.match(/^(\d+)\.\s(.*)/);
      if (numMatch) {
        return (
          <div key={idx} className="flex items-start gap-2 my-1.5 pl-1">
            <span className="text-[var(--text-primary)] font-bold shrink-0 text-[10px] leading-none bg-[var(--surface-muted)] px-1.5 py-1 rounded-md border border-[var(--border-subtle)] tabular-nums">
              {numMatch[1]}
            </span>
            <div className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
              {parseBold(numMatch[2])}
            </div>
          </div>
        );
      }

      return (
        <p
          key={idx}
          className="my-1 leading-relaxed text-xs sm:text-[13px] text-[var(--text-secondary)]"
        >
          {parseBold(line)}
        </p>
      );
    });
  };

  return (
    <div id="ai-savings-wizard-container" className="max-w-5xl mx-auto space-y-4 font-sans">
      {/* 1. Apple Smoked Black Glass & Natural Yellow 3D Context Header */}
      <div
        onMouseMove={handleHeroMove}
        onMouseLeave={() => setHeroTilt({ x: 0, y: 0 })}
        className="apple-black-glass overflow-hidden rounded-2xl p-4 sm:p-5 text-white"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-lg">
            <ChuseLogo size="md" className="mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-extrabold font-display tracking-[-0.025em] text-white leading-snug">
                Basket &amp; Meal Planner
              </h2>
              <p className="text-xs text-[#A3A3A3] leading-relaxed">
                Compare store splits, find cheaper house-brand swaps, and plan budget South African
                meals in Rands.
              </p>
            </div>
          </div>

          {/* Right 3D Perspective Floating Context Cards (Natural Black & Natural Yellow) */}
          <div
            aria-hidden="true"
            className="hidden md:flex chuse-3d-viewport items-center gap-3 shrink-0 select-none"
          >
            <div
              className="chuse-3d-stage flex items-center gap-3 transition-transform duration-300 ease-out"
              style={{
                transform: `rotateX(${heroTilt.x}deg) rotateY(${heroTilt.y}deg)`,
              }}
            >
              {/* Front White 3D Basket Card */}
              <div
                className="w-[178px] rounded-2xl bg-white border border-[#E5E7EB] px-3.5 py-3 shadow-[0_16px_30px_-8px_rgba(0,0,0,0.65)]"
                style={{
                  transform: 'translateZ(26px) rotateX(6deg) rotateY(-10deg) rotateZ(-1.5deg)',
                }}
              >
                <span className="text-[9px] font-bold tracking-[0.06em] uppercase text-[#6B7280] block">
                  Active Basket
                </span>
                <p className="text-lg font-extrabold text-[#0A0A0A] font-display tabular-nums leading-tight mt-0.5">
                  {basketSummaryStats.savingsSpread >= 1
                    ? `Save R${Math.round(basketSummaryStats.savingsSpread)}`
                    : basketSummaryStats.totalUnits > 0
                      ? `R${basketSummaryStats.minSum.toFixed(0)}`
                      : 'Ready'}
                </p>
                <p className="text-[10.5px] font-semibold text-[#059669] mt-0.5 tabular-nums">
                  {basketSummaryStats.totalUnits}{' '}
                  {basketSummaryStats.totalUnits === 1 ? 'item' : 'items'} · 7 stores
                </p>
              </div>

              {/* Back Apple Smoked Glass 3D Loyalty Card */}
              <div
                className="apple-dark-glass-card w-[162px] rounded-2xl px-3.5 py-3"
                style={{
                  transform: 'translateZ(-16px) rotateX(7deg) rotateY(-14deg) rotateZ(2deg)',
                }}
              >
                <span className="text-[9px] font-bold tracking-[0.06em] uppercase text-[#A3A3A3] block">
                  Loyalty Cards
                </span>
                <p className="text-base font-extrabold text-white font-display tabular-nums leading-tight mt-0.5">
                  {activeCards.length} of 7 Linked
                </p>
                <p className="text-[10px] font-semibold text-[#FFE600] mt-0.5 truncate">
                  {activeCards.length > 0
                    ? activeCards.map((c) => c.label.split(' ')[0]).slice(0, 2).join(' · ')
                    : 'All 7 chains supported'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main 2-Column Interactive Chat Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Chat Panel */}
        <div className="lg:col-span-8 bg-[var(--surface-elevated)] rounded-2xl border border-[var(--border-subtle)] flex flex-col h-[56dvh] min-h-[400px] max-h-[540px] overflow-hidden">
          {/* Messages Viewport */}
          <div
            ref={messagesContainerRef}
            className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-[var(--surface)]"
            style={{ perspective: '1000px' }}
          >
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 12, rotateX: -6 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ duration: 0.24, ease: SAMSUNG_EASE }}
                  className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role !== 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-[#0A0A0A] border border-[#262626] flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4 text-[#FFE600]" />
                    </div>
                  )}

                  <div
                    className={`max-w-[86%] rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0A0A0A] dark:bg-white text-white dark:text-[#0A0A0A] rounded-tr-sm font-medium'
                        : 'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-tl-sm'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      msg.text
                    ) : (
                      <div className="space-y-0.5">{formatText(msg.text)}</div>
                    )}
                    <span
                      className={`text-[10px] block mt-2 text-right font-medium tabular-nums ${
                        msg.role === 'user'
                          ? 'text-white/55 dark:text-[#0A0A0A]/55'
                          : 'text-[var(--text-tertiary)]'
                      }`}
                    >
                      {msg.timestamp.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-[#FFE600] text-[#0A0A0A] flex items-center justify-center shrink-0 mt-0.5 font-bold text-xs">
                      {user ? <User className="w-4 h-4" /> : 'U'}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Animated 3-Dot Thinking Indicator */}
            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-2.5 justify-start items-center"
              >
                <div className="w-8 h-8 rounded-xl bg-[#111827] dark:bg-[#1E222B] border border-[#262B34] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-[#FFD600]" />
                </div>
                <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-full px-4 py-2.5 text-xs flex items-center gap-2.5 text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    {[0, 1, 2].map((dotIdx) => (
                      <motion.span
                        key={dotIdx}
                        className="w-1.5 h-1.5 rounded-full bg-[#FFD600]"
                        animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                        transition={{
                          duration: 0.9,
                          repeat: Infinity,
                          delay: dotIdx * 0.16,
                        }}
                      />
                    ))}
                  </span>
                  <span className="font-medium">Comparing prices across 7 supermarkets...</span>
                </div>
              </motion.div>
            )}

            {error && (
              <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs p-3.5 rounded-xl flex items-center gap-2.5 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Floating Pill Input Composer */}
          <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage(inputText);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                placeholder={
                  !user && guestMessageCount >= 5
                    ? 'Sign in to continue chatting...'
                    : 'Ask about split trips, house brands, or budget meals...'
                }
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={isLoading || (!user && guestMessageCount >= 5)}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-full bg-[var(--surface-muted)] border border-[var(--border-subtle)] text-base sm:text-sm focus:outline-none focus:border-[#111827] dark:focus:border-white focus:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors placeholder:text-[var(--text-secondary)]"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.92 }}
                disabled={!inputText.trim() || isLoading || (!user && guestMessageCount >= 5)}
                aria-label="Send message"
                className="w-10 h-10 bg-[#FFE600] hover:bg-[#F2DA00] text-[#0A0A0A] rounded-full shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center border border-[#E5CE00]"
              >
                <Send className="w-4 h-4" />
              </motion.button>
            </form>

            {!user && (
              <div className="mt-2.5 flex items-center justify-between px-1.5">
                <p className="text-[11px] text-[var(--text-secondary)] font-medium tabular-nums">
                  {Math.max(0, 5 - guestMessageCount)} of 5 free guest messages remaining
                </p>
                <div className="w-24 bg-[var(--surface-muted)] h-1.5 rounded-full overflow-hidden shrink-0">
                  <div
                    className="bg-[#111827] dark:bg-[#FFD600] h-full transition-all duration-300"
                    style={{ width: `${Math.max(0, 100 - guestMessageCount * 20)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Interactive Action Dock */}
        <div className="lg:col-span-4 space-y-4">
          {/* Quick Prompts */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-2.5">
            <h3 className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
              Quick Prompts
            </h3>

            <div className="flex flex-col gap-2">
              {quickPrompts.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={idx}
                    type="button"
                    whileHover={{ y: -1.5 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => handleSendMessage(item.prompt)}
                    disabled={isLoading}
                    className="w-full min-h-[42px] text-left px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]/60 transition-colors text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-2 group cursor-pointer disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Icon className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] shrink-0 transition-colors" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 shrink-0 transition-all" />
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Basket Context Card */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
            <h3 className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5" />
              Basket Context
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="text-[var(--text-secondary)]">Items in basket</span>
                <span className="font-bold text-[var(--text-primary)] tabular-nums">
                  {basketSummaryStats.totalUnits}{' '}
                  {basketSummaryStats.totalUnits === 1 ? 'item' : 'items'}
                </span>
              </div>

              {user?.preferredStoreLocation && (
                <div className="flex justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-[var(--text-secondary)] flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Region
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {user.preferredStoreLocation}
                  </span>
                </div>
              )}

              {basketDetails.length > 0 ? (
                <div className="max-h-[140px] overflow-y-auto space-y-1.5 pt-1">
                  {basketDetails.map((item, idx) => {
                    if (!item) return null;
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-[var(--surface)] px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] text-[11px]"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {item.name}
                        </span>
                        <span className="text-[var(--text-secondary)] font-semibold shrink-0 ml-2 tabular-nums">
                          {item.quantity}× {item.unit}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
                  Your basket is empty. Add groceries from the catalog for tailored ZAR comparisons.
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5 items-center">
              {activeCards.length > 0 ? (
                activeCards.map((card) => (
                  <span
                    key={card.id}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#059669] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200/70 dark:border-emerald-800/70"
                  >
                    <CreditCard className="w-2.5 h-2.5" />
                    {card.label}
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <CreditCard className="w-3 h-3" />
                  All 7 supermarket loyalty cards supported
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
