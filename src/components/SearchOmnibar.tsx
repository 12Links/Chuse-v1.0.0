import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  X,
  Scan,
  Mic,
  MicOff,
  Clock,
  Plus,
  Tag
} from 'lucide-react';
import { Product } from '../types';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

interface SearchOmnibarProps {
  value: string;
  onChange: (val: string) => void;
  onSearchSubmit: (query: string) => void;
  products: Product[];
  onSelectProduct?: (product: Product) => void;
  onAddToBasket?: (productId: string) => void;
  onOpenBarcodeScanner?: () => void;
  placeholder?: string;
  isSearchingRealTime?: boolean;
}

const POPULAR_STAPLE_CHIPS = [
  { label: 'Milk 2L', query: 'milk 2l' },
  { label: 'White Bread', query: 'white bread' },
  { label: 'Cooking Oil', query: 'oil 2l' },
  { label: 'Large Eggs 18s', query: 'eggs 18' },
  { label: 'Spekko Rice 2kg', query: 'rice 2kg' },
  { label: 'White Sugar 2.5kg', query: 'sugar' },
  { label: 'Instant Coffee', query: 'coffee' }
];

export function SearchOmnibar({
  value,
  onChange,
  onSearchSubmit,
  products,
  onSelectProduct,
  onAddToBasket,
  onOpenBarcodeScanner,
  placeholder = 'Search groceries...',
  isSearchingRealTime = false
}: SearchOmnibarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('chuse_recent_searches');
      return stored ? JSON.parse(stored) : ['Clover Milk 2L', 'Albany Superior Bread', 'Sunfoil Oil'];
    } catch {
      return ['Clover Milk 2L', 'Albany Superior Bread', 'Sunfoil Oil'];
    }
  });

  const [isListening, setIsListening] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const saveRecentSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    const updated = [trimmed, ...recentSearches.filter(s => s.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
    setRecentSearches(updated);
    try {
      localStorage.setItem('chuse_recent_searches', JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed to save recent search to localStorage', e);
    }
  };

  const removeRecentSearch = (term: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = recentSearches.filter(s => s !== term);
    setRecentSearches(updated);
    try {
      localStorage.setItem('chuse_recent_searches', JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed to update recent search in localStorage', e);
    }
  };

  const handleSelectQuery = (term: string) => {
    onChange(term);
    saveRecentSearch(term);
    onSearchSubmit(term);
    setIsOpen(false);
  };

  // Voice Search Handler
  const handleVoiceSearch = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.info('Voice search is not supported in this browser. Try Chrome, Edge, or Safari.');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-ZA';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      setIsListening(true);

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          onChange(transcript);
          saveRecentSearch(transcript);
          onSearchSubmit(transcript);
        }
        setIsListening(false);
        setIsOpen(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (e) {
      console.warn('Speech recognition error:', e);
      setIsListening(false);
    }
  };

  // Instant matching products (up to 4 items)
  const matchedProducts = React.useMemo(() => {
    if (!value.trim()) return [];
    const query = value.toLowerCase().trim();
    const tokens = query.split(/\s+/).filter(Boolean);

    return products
      .filter(p => {
        const text = `${p.name} ${p.category} ${p.unit || ''}`.toLowerCase();
        return tokens.every(tok => text.includes(tok));
      })
      .slice(0, 4);
  }, [value, products]);

  return (
    <div ref={containerRef} className="relative w-full max-w-full">
      {/* Search Input Bar (44px min height, 16px on mobile to prevent iOS Safari focus zoom) */}
      <div className="relative flex items-center">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />

        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (value.trim()) {
                saveRecentSearch(value);
                onSearchSubmit(value.trim());
                setIsOpen(false);
              }
            } else if (e.key === 'Escape') {
              setIsOpen(false);
            }
          }}
          placeholder={placeholder}
          aria-label="Search groceries across supermarkets"
          className="w-full min-h-[42px] pl-10 pr-28 py-2 rounded-full bg-[var(--surface-muted)] border border-transparent text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[#2189FF] focus:bg-[var(--surface-elevated)] focus:ring-2 focus:ring-[#2189FF]/20 transition-all duration-200 font-sans"
        />

        {/* Right Action Controls */}
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                inputRef.current?.focus();
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-subtle)]/50 cursor-pointer transition-colors"
              title="Clear search"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleVoiceSearch}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isListening
                ? 'bg-[#D62E2E] text-white animate-pulse'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-subtle)]/50'
            }`}
            title={isListening ? 'Listening...' : 'Voice search (English ZA)'}
            aria-label={isListening ? 'Listening for voice search' : 'Search by voice'}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {onOpenBarcodeScanner && (
            <button
              type="button"
              onClick={onOpenBarcodeScanner}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:text-[#2189FF] hover:bg-[var(--border-subtle)]/50 transition-colors cursor-pointer"
              title="Scan barcode"
              aria-label="Scan barcode with camera"
            >
              <Scan className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Typeahead Flyout Dropdown */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.99 }}
            transition={{ duration: 0.2, ease: [0.35, 0, 0.36, 1] }}
            className="absolute left-0 right-0 top-full mt-2 bg-[var(--surface-elevated)] rounded-[20px] shadow-2xl border border-[var(--border-subtle)] z-50 max-h-[65dvh] overflow-y-auto font-sans"
          >
            {/* Matching Products */}
            {value.trim() && matchedProducts.length > 0 && (
              <div className="p-3 border-b border-slate-100 bg-slate-50/60">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    Quick matches
                  </span>
                  <span className="tabular-nums">
                    {isSearchingRealTime ? 'Searching live...' : `${matchedProducts.length} shown`}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {matchedProducts.map((p) => {
                    const validPrices = p.prices.filter(pr => pr.inStock && pr.price > 0);
                    const minPrice = validPrices.length > 0 ? Math.min(...validPrices.map(pr => pr.price)) : 0;
                    const cheapestPriceObj = validPrices.find(pr => pr.price === minPrice);
                    const retailer = cheapestPriceObj ? RETAILER_THEMES[cheapestPriceObj.storeId] : null;

                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          onSelectProduct?.(p);
                          setIsOpen(false);
                        }}
                        className="p-2 rounded-lg bg-white border border-slate-200/80 hover:border-slate-300 active:bg-slate-50 flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={p.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=80'}
                            alt={p.name}
                            className="w-10 h-10 object-contain bg-slate-50 rounded-md p-1 border border-slate-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <h5 className="text-xs font-semibold text-slate-900 truncate">
                              {p.name}
                            </h5>
                            <div className="flex items-center gap-1.5 text-xs mt-0.5">
                              <span className="font-bold text-slate-950 tabular-nums">
                                R{minPrice.toFixed(2)}
                              </span>
                              {retailer && (
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${retailer.badgeBg} ${retailer.badgeText}`}
                                >
                                  {retailer.shortName}
                                </span>
                              )}
                              {p.unit && (
                                <span className="text-[11px] text-slate-500">· {p.unit}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {onAddToBasket && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToBasket(p.id);
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#FFE600] hover:bg-[#F5DC00] active:scale-95 text-slate-950 font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer border border-amber-300/60 transition-all"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Popular Staple Quick Chips */}
            <div className="p-3 border-b border-slate-100">
              <span className="text-xs font-semibold text-slate-500 block mb-2">
                Popular staples
              </span>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_STAPLE_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleSelectQuery(chip.query)}
                    className="min-h-[36px] px-3 py-1 rounded-full text-xs font-medium bg-slate-100 hover:bg-slate-200 active:bg-slate-200 text-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Tag className="w-3 h-3 text-slate-500" />
                    <span>{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <div className="p-3">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Recent searches
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRecentSearches([]);
                      localStorage.removeItem('chuse_recent_searches');
                    }}
                    className="text-slate-500 hover:text-slate-900 text-xs font-medium px-2 py-1 rounded cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      onClick={() => handleSelectQuery(term)}
                      className="min-h-[40px] px-1.5 flex items-center justify-between hover:bg-slate-50 active:bg-slate-100 rounded-lg cursor-pointer transition-colors"
                    >
                      <span className="text-xs font-medium text-slate-700 truncate pr-2">
                        {term}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => removeRecentSearch(term, e)}
                        className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                        title="Remove recent search"
                        aria-label={`Remove ${term} from recent searches`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
