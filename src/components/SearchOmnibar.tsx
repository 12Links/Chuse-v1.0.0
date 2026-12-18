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
  placeholder = 'Search groceries, brands, or scan barcode',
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
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />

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
          className={`w-full min-h-[42px] pl-10 ${value ? 'pr-24' : 'pr-16'} py-2 rounded-full bg-[var(--surface-muted)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[#111827] dark:focus:border-white focus:bg-[var(--surface-elevated)] transition-all duration-200 font-sans`}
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
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-subtle)]/50 transition-colors cursor-pointer"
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
              <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--surface-studio)]">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-2">
                  <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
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
                        className="p-2 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:bg-[var(--surface-studio)] flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={
                              p.imageUrl ||
                              `https://placehold.co/80x80/f8fafc/0f172a?text=${encodeURIComponent(p.name.slice(0, 8))}`
                            }
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = `https://placehold.co/80x80?text=${encodeURIComponent(
                                p.name.charAt(0)
                              )}`;
                            }}
                            className="w-10 h-10 object-contain bg-[var(--surface-studio)] rounded-md p-1 border border-[var(--border-subtle)] shrink-0"
                          />
                          <div className="min-w-0">
                            <h5 className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {p.name}
                            </h5>
                            <div className="flex items-center gap-1.5 text-xs mt-0.5">
                              <span className="font-bold text-[var(--text-primary)] tabular-nums">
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
                                <span className="text-[11px] text-[var(--text-secondary)]">· {p.unit}</span>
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
                            className="min-h-[36px] px-3 rounded-lg bg-[#FFE600] hover:bg-[#F5DC00] active:scale-95 text-black font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer border border-amber-300/60 transition-all"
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
            <div className="p-3 border-b border-[var(--border-subtle)]">
              <span className="text-xs font-semibold text-[var(--text-secondary)] block mb-2">
                Popular staples
              </span>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_STAPLE_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleSelectQuery(chip.query)}
                    className="min-h-[36px] px-3 py-1 rounded-full text-xs font-medium bg-[var(--surface-muted)] hover:bg-[var(--border-subtle)] active:bg-slate-200 text-[var(--text-primary)] transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Tag className="w-3 h-3 text-[var(--text-secondary)]" />
                    <span>{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <div className="p-3">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1.5">
                  <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <Clock className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    Recent searches
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRecentSearches([]);
                      localStorage.removeItem('chuse_recent_searches');
                    }}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium px-2 py-1 rounded cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      onClick={() => handleSelectQuery(term)}
                      className="min-h-[40px] px-1.5 flex items-center justify-between hover:bg-[var(--surface-studio)] active:bg-[var(--surface-muted)] rounded-lg cursor-pointer transition-colors"
                    >
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate pr-2">
                        {term}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => removeRecentSearch(term, e)}
                        className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer shrink-0"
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
