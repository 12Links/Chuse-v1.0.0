import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Send,
  Bot,
  User,
  AlertCircle,
  ArrowRight,
  ShoppingBag,
  Flame,
  RefreshCw,
  Gift,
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
  woolworths: 'W-Rewards',
  shoprite: 'Shoprite Xtra Savings',
  spar: 'SPAR Rewards'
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
    const welcomeText = `**Howzit! I am the chuse. Saving Wizard!**

I am your Gemini-powered South African grocery budget coach. I scan **Woolworths, Checkers, Pick n Pay, Shoprite, SPAR, Food Lover's Market, and Boxer** to find you the sharpest household savings in ZAR.

${
  basketDetails.length > 0
    ? `I see **${basketDetails.length} item(s)** in your shopping basket right now. Tap one of the quick optimization chips on the right, or ask me anything to stretch your Rands further!`
    : 'Your basket is currently empty! Add staples like Sasko bread, Clover milk, or fresh produce from the catalog, then ask me to split, swap house brands, or build a budget meal plan.'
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
            text: `**You've reached your 5 free guest messages!**\n\nSign in or create a free **chuse.** account to unlock unlimited AI basket coaching, saved loyalty cards, and multi-store price alerts.`,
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
        throw new Error('Unable to reach the chuse. AI Wizard service right now.');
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
      label: 'Suggest smart house-brand swaps',
      prompt:
        'Look at the items in my basket and suggest equivalent South African house-brand alternatives (PnP No Name, Checkers Housebrand, Shoprite Ritebrand, SPAR Brand, Boxer) and estimate my total ZAR savings.'
    },
    {
      label: 'Budget South African dinner ideas',
      prompt:
        'Based on my current basket, suggest a lekker, budget-friendly South African dinner recipe and list any missing pantry staples with estimated store prices.'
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
        <strong key={match.index} className="font-extrabold text-slate-950">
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
            className="text-xs font-black text-slate-900 mt-4 mb-1.5 uppercase tracking-wider"
          >
            {parseBold(trimmed.replace(/^###\s*/, ''))}
          </h4>
        );
      }
      if (trimmed.startsWith('##')) {
        return (
          <h3
            key={idx}
            className="text-sm font-black text-slate-900 mt-5 mb-2 uppercase tracking-wide border-b border-slate-100 pb-1"
          >
            {parseBold(trimmed.replace(/^##\s*/, ''))}
          </h3>
        );
      }
      if (trimmed.startsWith('#')) {
        return (
          <h2
            key={idx}
            className="text-base font-black text-slate-900 mt-5 mb-2 uppercase tracking-wide border-b border-slate-200 pb-1"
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
            <div className="text-xs text-slate-600 font-medium leading-relaxed">
              {parseBold(listText)}
            </div>
          </div>
        );
      }

      const numMatch = trimmed.match(/^(\d+)\.\s(.*)/);
      if (numMatch) {
        return (
          <div key={idx} className="flex items-start gap-2.5 my-2 pl-1.5">
            <span className="text-slate-600 font-bold shrink-0 text-[10px] font-sans leading-none bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/60">
              {numMatch[1]}
            </span>
            <div className="text-xs text-slate-600 font-medium leading-relaxed">
              {parseBold(numMatch[2])}
            </div>
          </div>
        );
      }

      return (
        <p key={idx} className="my-1.5 leading-relaxed text-xs text-slate-600 font-medium">
          {parseBold(line)}
        </p>
      );
    });
  };

  return (
    <div id="ai-savings-wizard-container" className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="bg-yellow-400 text-slate-950 text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest">
              Gemini AI
            </span>
            <span className="bg-slate-950 text-[#FFE600] text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest border border-slate-800">
              7 SA Supermarkets Indexed
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-900 uppercase flex items-center gap-2 tracking-tight">
            <Sparkles className="w-6 h-6 text-yellow-500 fill-yellow-400 animate-pulse shrink-0" />
            chuse. Saving Wizard
          </h2>
          <p className="text-xs text-slate-500 font-bold mt-1">
            Analyze basket configurations, house-brand swaps, and live multi-store split-saving plans
          </p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chat Panel */}
        <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/80 shadow-xs flex flex-col h-[560px] overflow-hidden">
          <div className="bg-slate-950 text-white px-6 py-4 flex items-center justify-between shrink-0 border-b border-slate-900">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center font-black">
                <Sparkles className="w-4 h-4 text-[#FFE600] fill-[#FFE600]" />
              </div>
              <div>
                <span className="text-xs font-black block tracking-tight leading-none text-white">
                  Saving Wizard v4.0
                </span>
                <span className="text-[9px] uppercase tracking-widest text-[#FFE600] font-black block mt-1">
                  Active Budget Coach
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[10px] font-black text-emerald-400 uppercase tracking-widest">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              Live Context
            </div>
          </div>

          {/* Messages Viewport */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/40">
            <AnimatePresence initial={false}>
              {messages.map(msg => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`flex gap-3.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role !== 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-white shrink-0 shadow-xs mt-1">
                      <Bot className="w-4 h-4 text-[#FFE600]" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl p-4 text-xs font-medium shadow-2xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-slate-950 text-white border border-slate-800 rounded-tr-none'
                        : 'bg-white border border-slate-100 text-slate-800 rounded-tl-none'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      msg.text
                    ) : (
                      <div className="space-y-1">{formatText(msg.text)}</div>
                    )}
                    <span
                      className={`text-[8px] block mt-2 text-right font-black tracking-wider uppercase font-sans ${
                        msg.role === 'user' ? 'text-[#FFE600]' : 'text-slate-400'
                      }`}
                    >
                      {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-[#FFE600] border border-yellow-400 flex items-center justify-center text-slate-950 shrink-0 shadow-xs mt-1 uppercase font-black text-[10px] font-sans">
                      {user ? <User className="w-4 h-4" /> : 'U'}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>

            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-3.5 justify-start"
              >
                <div className="w-8 h-8 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-white shrink-0 animate-spin">
                  <RefreshCw className="w-3.5 h-3.5 text-[#FFE600]" />
                </div>
                <div className="bg-white border border-slate-100 rounded-2xl rounded-tl-none p-4 text-xs shadow-2xs flex items-center gap-3">
                  <div className="flex gap-1 shrink-0">
                    <span className="w-1.5 h-1.5 bg-slate-600 rounded-full animate-bounce" />
                    <span className="w-1.5 h-1.5 bg-slate-600 rounded-full animate-bounce delay-150" />
                    <span className="w-1.5 h-1.5 bg-slate-600 rounded-full animate-bounce delay-300" />
                  </div>
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                    Computing ZAR savings across 7 retailers...
                  </span>
                </div>
              </motion.div>
            )}

            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-4 rounded-2xl flex items-center gap-2.5 font-bold">
                <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <div className="p-4 border-t border-slate-100 bg-white shrink-0">
            <form
              onSubmit={e => {
                e.preventDefault();
                handleSendMessage(inputText);
              }}
              className="flex gap-3"
            >
              <input
                type="text"
                placeholder={
                  !user && guestMessageCount >= 5
                    ? 'Sign in to continue chatting...'
                    : 'Ask about split-shopping, house-brand swaps, or budget meals...'
                }
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                disabled={isLoading || (!user && guestMessageCount >= 5)}
                className="flex-1 px-5 py-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-4 focus:ring-amber-500/10 focus:border-[#FFE600] focus:bg-white font-semibold text-slate-800 transition-all placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isLoading || (!user && guestMessageCount >= 5)}
                className="p-3.5 bg-[#FFE600] hover:bg-yellow-400 text-slate-950 rounded-2xl shrink-0 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 flex items-center justify-center font-bold"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            {!user && (
              <div className="mt-3 flex items-center justify-between px-1">
                <p className="text-[10px] text-slate-400 font-bold">
                  {Math.max(0, 5 - guestMessageCount)} free guest messages remaining
                </p>
                <div className="w-24 bg-slate-100 h-1.5 rounded-full overflow-hidden shrink-0">
                  <div
                    className="bg-[#FFE600] h-full transition-all duration-300"
                    style={{ width: `${Math.max(0, 100 - guestMessageCount * 20)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          {/* Quick Prompts */}
          <div className="bg-slate-50/70 border border-slate-200/70 rounded-3xl p-5 space-y-4">
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-widest flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-500 shrink-0" />
              Quick Budget Prompts
            </h3>
            <p className="text-[11px] text-slate-500 leading-relaxed font-bold">
              Tap any chip below to ask the Saving Wizard right away:
            </p>

            <div className="flex flex-col gap-2.5">
              {quickPrompts.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(item.prompt)}
                  disabled={isLoading}
                  className="w-full text-left p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-[#FFE600] transition-all text-[11px] font-black text-slate-700 flex items-center justify-between group cursor-pointer disabled:opacity-50"
                >
                  <span className="truncate pr-2">{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-950 shrink-0 group-hover:translate-x-1 transition-all" />
                </button>
              ))}
            </div>
          </div>

          {/* Active Shopping Context */}
          <div className="bg-slate-950 text-white rounded-3xl p-5 space-y-4 relative overflow-hidden border border-slate-900 shadow-md">
            <div className="absolute top-0 right-0 w-24 h-24 bg-[#FFE600]/5 rounded-full blur-2xl" />

            <h3 className="text-xs font-black text-[#FFE600] uppercase tracking-widest flex items-center gap-2 select-none">
              <ShoppingBag className="w-4 h-4" />
              Active Shopping Context
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-slate-900 pb-2">
                <span className="text-slate-400 font-bold">Basket Items:</span>
                <span className="font-extrabold text-[#FFE600]">{basketDetails.length} items</span>
              </div>

              {user?.preferredStoreLocation && (
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-400 font-bold flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#FFE600]" /> Region:
                  </span>
                  <span className="font-extrabold text-slate-200">
                    {user.preferredStoreLocation}
                  </span>
                </div>
              )}

              {basketDetails.length > 0 ? (
                <div className="max-h-[150px] overflow-y-auto space-y-2 pr-1 pt-1">
                  {basketDetails.map((item, idx) => {
                    if (!item) return null;
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-slate-900/70 p-2.5 rounded-xl border border-slate-800 text-[10px]"
                      >
                        <span className="truncate font-black text-slate-200">{item.name}</span>
                        <span className="font-sans text-[9px] text-[#FFE600] px-2 py-0.5 rounded-md bg-white/5 font-bold shrink-0 ml-2 border border-white/5">
                          {item.quantity}x {item.unit}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic leading-relaxed pt-1">
                  Your basket is empty—add items from the catalog or ask general SA grocery questions!
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-900 flex flex-wrap gap-1.5 items-center">
              {activeCards.length > 0 ? (
                activeCards.map(card => (
                  <span
                    key={card.id}
                    className="inline-flex items-center gap-1 text-[9px] font-extrabold uppercase text-[#FFE600] bg-white/5 px-2.5 py-1 rounded-full tracking-wider border border-white/10"
                  >
                    <CreditCard className="w-2.5 h-2.5" />
                    {card.label}
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[9px] font-extrabold uppercase text-[#FFE600] bg-white/5 px-2.5 py-1 rounded-full tracking-wider border border-white/5 select-none">
                  <Flame className="w-3 h-3 text-[#FFE600] fill-[#FFE600]" />
                  All 7 Loyalty Schemes Supported
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}