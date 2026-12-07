import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MessageSquareText,
  Send,
  Bot,
  User,
  AlertCircle,
  ArrowRight,
  ShoppingBag,
  RefreshCw,
  CreditCard,
  MapPin
} from 'lucide-react';
import { Product, BasketItem, UserProfile } from '../types';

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
  boxer: 'Boxer Rewards'
};

export default function AISavingsWizard({
  products,
  basket,
  user,
  onAuthRequest
}: AISavingsWizardProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guestMessageCount, setGuestMessageCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('guest_ai_wizard_messages');
      const parsed = saved ? parseInt(saved, 10) : 0;
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Hydrate basket payload using canonical camelCase productId contract
  const basketDetails = useMemo(() => {
    return basket
      .map(item => {
        const prod = products.find(p => p.id === item.productId);
        if (!prod) return null;
        return {
          productId: prod.id,
          name: prod.name,
          unit: prod.unit,
          category: prod.category,
          quantity: item.quantity,
          prices: prod.prices.map(pr => ({
            storeId: pr.storeId,
            price: pr.price,
            onSpecial: pr.onSpecial,
            inStock: pr.inStock
          }))
        };
      })
      .filter(Boolean);
  }, [basket, products]);

  const activeCards = useMemo(() => {
    if (!user?.loyaltyCards) return [];
    return Object.entries(user.loyaltyCards)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([slug]) => ({
        id: slug,
        label: LOYALTY_DISPLAY[slug] || slug
      }));
  }, [user]);

  useEffect(() => {
    const welcomeText = `**chuse. Meal & Basket Planner**

I compare your list across **Woolworths, Checkers, Pick n Pay, Shoprite, SPAR, Food Lover's Market, and Boxer** to help lower your grocery bill in Rands.

${
  basketDetails.length > 0
    ? `You currently have **${basketDetails.length} item(s)** in your basket. Pick a quick prompt on the right, or ask for budget meal ideas and store splits.`
    : 'Your basket is empty. Add staples like bread, milk, or cooking oil from the catalog, then ask for store splits, store-brand swaps, or budget meal ideas.'
}`;

    setMessages(prev => {
      if (prev.length === 0) {
        return [
          {
            id: 'welcome-msg',
            role: 'assistant',
            text: welcomeText,
            timestamp: new Date()
          }
        ];
      }
      if (prev.length === 1 && prev[0].id === 'welcome-msg' && prev[0].text !== welcomeText) {
        return [{ ...prev[0], text: welcomeText }];
      }
      return prev;
    });
  }, [basketDetails.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || isLoading) return;

    if (!user && guestMessageCount >= 5) {
      onAuthRequest();
      setMessages(prev => {
        const lastMsg = prev[prev.length - 1];
        if (lastMsg?.id.startsWith('assistant-limit-')) {
          return prev;
        }
        return [
          ...prev,
          {
            id: `assistant-limit-${Date.now()}`,
            role: 'assistant',
            text: `**You've used your 5 free guest messages.**\n\nSign in or create a free **chuse.** account for unlimited basket help, saved loyalty cards, and price-drop alerts.`,
            timestamp: new Date()
          }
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
        timestamp: new Date()
      }
    ];

    setMessages(newMessages);
    setInputText('');
    setIsLoading(true);

    try {
      const history = newMessages
        .filter(
          m =>
            m.id !== 'welcome-msg' &&
            !m.id.startsWith('assistant-limit-') &&
            m.id !== userMsgId
        )
        .map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          text: m.text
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
        history
      };

      // Primary CTO-standardized FastAPI endpoint
      let response: Response | null = null;
      try {
        response = await fetch('/api/py/ai-wizard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestPayload)
        });
      } catch {
        response = null;
      }

      // Fallback to Express AI proxy if FastAPI route is unavailable or fails
      if (
        !response ||
        !response.ok ||
        !response.headers.get('content-type')?.includes('application/json')
      ) {
        response = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestPayload)
        });
      }

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        throw new Error('Could not reach Basket Helper right now. Please try again shortly.');
      }

      const data = await response.json();
      const replyText =
        data.reply || data.text || data.response || 'No savings recommendation returned.';

      if (!user) {
        setGuestMessageCount(prev => {
          const next = prev + 1;
          try {
            localStorage.setItem('guest_ai_wizard_messages', next.toString());
          } catch {
            // Ignore storage quota / private mode errors
          }
          return next;
        });
      }

      setMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: new Date()
        }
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
      label: 'Split basket for maximum savings',
      prompt:
        'Analyze my current basket and split it across Checkers, Woolworths, Pick n Pay, Shoprite, SPAR, Food Lover’s Market, and Boxer so I pay the absolute minimum ZAR total.'
    },
    {
      label: 'Suggest store-brand swaps',
      prompt:
        'Look at the items in my basket and suggest equivalent South African house-brand alternatives (PnP No Name, Checkers Housebrand, Shoprite Ritebrand, SPAR Brand, Boxer) and estimate my total ZAR savings.'
    },
    {
      label: 'Budget South African dinner ideas',
      prompt:
        'Based on my current basket, suggest a practical, budget-friendly South African dinner recipe and list any missing pantry staples with estimated store prices.'
    },
    {
      label: 'Cheapest bread, milk & fresh produce',
      prompt:
        'Compare current prices across all 7 South African supermarkets (including Boxer and Food Lover’s Market) for everyday essentials like Sasko bread, Clover milk, and fresh produce.'
    }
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
        <strong key={match.index} className="font-extrabold text-[var(--text-primary)]">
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

      if (!trimmed) {
        return <div key={idx} className="h-2" />;
      }

      if (trimmed.startsWith('###')) {
        return (
          <h4
            key={idx}
            className="text-xs font-black text-[var(--text-primary)] mt-4 mb-1.5 uppercase tracking-wider"
          >
            {parseBold(trimmed.replace(/^###\s*/, ''))}
          </h4>
        );
      }
      if (trimmed.startsWith('##')) {
        return (
          <h3
            key={idx}
            className="text-sm font-black text-[var(--text-primary)] mt-5 mb-2 uppercase tracking-wide border-b border-[var(--border-subtle)] pb-1"
          >
            {parseBold(trimmed.replace(/^##\s*/, ''))}
          </h3>
        );
      }
      if (trimmed.startsWith('#')) {
        return (
          <h2
            key={idx}
            className="text-base font-black text-[var(--text-primary)] mt-5 mb-2 uppercase tracking-wide border-b border-[var(--border-subtle)] pb-1"
          >
            {parseBold(trimmed.replace(/^#\s*/, ''))}
          </h2>
        );
      }

      if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
        const listText = trimmed.substring(2);
        return (
          <div key={idx} className="flex items-start gap-2.5 my-2 pl-1.5">
            <span className="text-[#FFE600] font-black shrink-0 text-sm leading-none select-none">
              ▪
            </span>
            <div className="text-xs text-[var(--text-secondary)] font-medium leading-relaxed">
              {parseBold(listText)}
            </div>
          </div>
        );
      }

      const numMatch = trimmed.match(/^(\d+)\.\s(.*)/);
      if (numMatch) {
        return (
          <div key={idx} className="flex items-start gap-2.5 my-2 pl-1.5">
            <span className="text-[var(--text-secondary)] font-bold shrink-0 text-[10px] font-sans leading-none bg-[var(--surface-muted)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)]">
              {numMatch[1]}
            </span>
            <div className="text-xs text-[var(--text-secondary)] font-medium leading-relaxed">
              {parseBold(numMatch[2])}
            </div>
          </div>
        );
      }

      return (
        <p key={idx} className="my-1.5 leading-relaxed text-xs text-[var(--text-secondary)] font-medium">
          {parseBold(line)}
        </p>
      );
    });
  };

  return (
    <div id="ai-savings-wizard-container" className="max-w-4xl mx-auto space-y-5 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div>
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className="bg-[var(--surface-muted)] text-[var(--text-primary)] text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[var(--border-subtle)]">
              Basket Helper
            </span>
            <span className="bg-emerald-50 text-emerald-800 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-emerald-200">
              7 SA Supermarkets
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-display flex items-center gap-2 tracking-tight">
            <MessageSquareText className="w-5 h-5 text-[var(--text-primary)] shrink-0" />
            chuse. Basket Helper
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Compare basket totals, find cheaper store-brand swaps, and plan budget meals in Rands
          </p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Chat Panel */}
        <div className="lg:col-span-8 bg-[var(--surface-elevated)] rounded-2xl border border-[var(--border-subtle)] flex flex-col h-[60dvh] min-h-[420px] max-h-[580px] overflow-hidden">
          <div className="bg-[var(--surface-studio)] text-[var(--text-primary)] px-4 sm:px-5 py-3.5 flex items-center justify-between shrink-0 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-slate-950 flex items-center justify-center">
                <Bot className="w-4 h-4 text-[#FFE600]" />
              </div>
              <div>
                <span className="text-sm font-bold block leading-tight text-[var(--text-primary)]">
                  Basket Helper
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  Uses your current basket &amp; loyalty cards
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
              Ready
            </div>
          </div>

          {/* Messages Viewport */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[var(--surface-studio)]">
            <AnimatePresence initial={false}>
              {messages.map(msg => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={`flex gap-2.5 sm:gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role !== 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-slate-950 flex items-center justify-center text-white shrink-0 mt-0.5">
                      <Bot className="w-4 h-4 text-[#FFE600]" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl p-3.5 text-xs sm:text-[13px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-slate-950 text-white rounded-tr-sm'
                        : 'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-tl-sm'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      msg.text
                    ) : (
                      <div className="space-y-1">{formatText(msg.text)}</div>
                    )}
                    <span
                      className={`text-[10px] block mt-2 text-right font-medium tabular-nums ${
                        msg.role === 'user' ? 'text-[var(--text-secondary)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-[#FFE600] border border-amber-300/80 flex items-center justify-center text-black shrink-0 mt-0.5 font-bold text-xs">
                      {user ? <User className="w-4 h-4" /> : 'U'}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>

            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-3 justify-start"
              >
                <div className="w-8 h-8 rounded-xl bg-slate-950 flex items-center justify-center text-white shrink-0">
                  <RefreshCw className="w-3.5 h-3.5 text-[#FFE600] animate-spin" />
                </div>
                <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl rounded-tl-sm px-4 py-3 text-xs flex items-center gap-2.5 text-[var(--text-secondary)]">
                  <span className="font-medium">Checking prices across 7 supermarkets...</span>
                </div>
              </motion.div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3.5 rounded-xl flex items-center gap-2.5 font-medium">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <div className="p-3.5 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] shrink-0">
            <form
              onSubmit={e => {
                e.preventDefault();
                handleSendMessage(inputText);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                placeholder={
                  !user && guestMessageCount >= 5
                    ? 'Sign in to continue chatting...'
                    : 'Ask about split trips, house brands, or budget meals...'
                }
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                disabled={isLoading || (!user && guestMessageCount >= 5)}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--surface-studio)] border border-[var(--border-subtle)] text-base sm:text-sm focus:outline-none focus:border-slate-900 focus:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors placeholder:text-[var(--text-secondary)]"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isLoading || (!user && guestMessageCount >= 5)}
                aria-label="Send message"
                className="w-11 h-11 bg-[#FFE600] hover:bg-[#F5DC00] text-black rounded-xl shrink-0 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 flex items-center justify-center border border-amber-300/80"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            {!user && (
              <div className="mt-2.5 flex items-center justify-between px-1">
                <p className="text-[11px] text-[var(--text-secondary)] font-medium tabular-nums">
                  {Math.max(0, 5 - guestMessageCount)} of 5 free guest messages remaining
                </p>
                <div className="w-24 bg-[var(--surface-muted)] h-1.5 rounded-full overflow-hidden shrink-0">
                  <div
                    className="bg-slate-900 h-full transition-all duration-300"
                    style={{ width: `${Math.max(0, 100 - guestMessageCount * 20)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          {/* Quick Prompts */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
              Quick questions
            </h3>

            <div className="flex flex-col gap-2">
              {quickPrompts.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(item.prompt)}
                  disabled={isLoading}
                  className="w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl bg-[var(--surface-studio)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)] active:scale-[0.99] transition-all text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between group cursor-pointer disabled:opacity-50"
                >
                  <span className="truncate pr-2">{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          </div>

          {/* Basket Context Card */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              Basket context
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="text-[var(--text-secondary)]">Items in basket</span>
                <span className="font-bold text-[var(--text-primary)] tabular-nums">{basketDetails.length} items</span>
              </div>

              {user?.preferredStoreLocation && (
                <div className="flex justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-[var(--text-secondary)] flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[var(--text-secondary)]" /> Region
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {user.preferredStoreLocation}
                  </span>
                </div>
              )}

              {basketDetails.length > 0 ? (
                <div className="max-h-[150px] overflow-y-auto space-y-1.5 pt-1">
                  {basketDetails.map((item, idx) => {
                    if (!item) return null;
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-[var(--surface-studio)] px-2.5 py-2 rounded-lg border border-[var(--border-subtle)] text-[11px]"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">{item.name}</span>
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
                activeCards.map(card => (
                  <span
                    key={card.id}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200"
                  >
                    <CreditCard className="w-2.5 h-2.5" />
                    {card.label}
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  <CreditCard className="w-3 h-3 text-[var(--text-secondary)]" />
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