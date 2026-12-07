import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface SlideItem {
  id: string;
  imageUrl: string;
  fallbackGradient: string;
  headline: string;
  subtitle: string;
  product: {
    name: string;
    unit: string;
    price: string;
    store: string;
    storeBadgeClass: string;
    thumbUrl: string;
  };
}

const SLIDES: SlideItem[] = [
  {
    id: 'produce-staples',
    imageUrl:
      'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&auto=format&fit=crop&q=85',
    fallbackGradient: 'from-emerald-900 via-slate-900 to-slate-950',
    headline: 'Compare everyday groceries in seconds',
    subtitle: 'See real shelf prices across South Africa’s 7 major supermarkets before you shop.',
    product: {
      name: 'Clover Fresh Milk',
      unit: '2L',
      price: 'R29.91',
      store: 'Checkers',
      storeBadgeClass: 'bg-[#004D40] text-[#FFE600]',
      thumbUrl:
        'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=120&h=120&fit=crop&auto=format&q=80'
    }
  },
  {
    id: 'bakery-specials',
    imageUrl:
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=1200&auto=format&fit=crop&q=85',
    fallbackGradient: 'from-amber-900 via-stone-900 to-slate-950',
    headline: 'Spot real specials across 7 stores',
    subtitle: 'Track 30-day price lows on bread, milk, eggs, and weekly family essentials.',
    product: {
      name: 'Albany Superior White',
      unit: '700g',
      price: 'R17.99',
      store: 'Shoprite',
      storeBadgeClass: 'bg-[#DC2626] text-white',
      thumbUrl:
        'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=120&h=120&fit=crop&auto=format&q=80'
    }
  },
  {
    id: 'pantry-baskets',
    imageUrl:
      'https://images.unsplash.com/photo-1578916171728-46686eac8d58?w=1200&auto=format&fit=crop&q=85',
    fallbackGradient: 'from-slate-800 via-slate-900 to-slate-950',
    headline: 'Plan your grocery basket before you shop',
    subtitle: 'Compare one-stop totals against split-store savings in one clean view.',
    product: {
      name: 'Tastic Long Grain Rice',
      unit: '2kg',
      price: 'R45.31',
      store: 'Boxer',
      storeBadgeClass: 'bg-[#EA580C] text-white',
      thumbUrl:
        'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=120&h=120&fit=crop&auto=format&q=80'
    }
  },
  {
    id: 'fresh-market',
    imageUrl:
      'https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=1200&auto=format&fit=crop&q=85',
    fallbackGradient: 'from-teal-900 via-slate-900 to-slate-950',
    headline: 'Your loyalty cards, factored in',
    subtitle: 'Link Xtra Savings, Smart Shopper, and WRewards to include member prices.',
    product: {
      name: 'Large Eggs Pack',
      unit: '18pk',
      price: 'R52.99',
      store: 'PnP',
      storeBadgeClass: 'bg-[#0B2B6B] text-white',
      thumbUrl:
        'https://images.unsplash.com/photo-1516448620398-c5f44bf9f441?w=120&h=120&fit=crop&auto=format&q=80'
    }
  }
];

const AUTO_ADVANCE_MS = 5500;

export function SignUpCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const currentSlide = SLIDES[activeIndex];

  return (
    <div className="h-full w-full p-4 bg-white font-sans">
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative h-full w-full rounded-3xl overflow-hidden bg-slate-900 shadow-sm border border-slate-200/80 flex flex-col justify-between"
      >
        {/* Stacked Preloaded Slide Images — seamless crossfade with zero dark gaps */}
        {SLIDES.map((slide, idx) => {
          const isActive = idx === activeIndex;
          return (
            <div
              key={slide.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 bg-gradient-to-br ${slide.fallbackGradient} transition-all duration-700 ease-out ${
                isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.03] pointer-events-none'
              }`}
            >
              {!failedImages[slide.id] && (
                <img
                  src={slide.imageUrl}
                  alt={slide.headline}
                  className="w-full h-full object-cover"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [slide.id]: true }))
                  }
                />
              )}
            </div>
          );
        })}

        {/* Subtle Dark Bottom Gradient Scrim for Effortless Legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/15 pointer-events-none" />

        {/* Top-Left Clean Wordmark Only */}
        <div className="relative z-10 p-7 sm:p-8 flex items-center justify-between">
          <span className="text-3xl font-black font-display lowercase tracking-tight text-white leading-none select-none">
            chuse<span className="text-[#FFE600] text-4xl font-black">.</span>
          </span>
        </div>

        {/* Bottom Content: Headline, Floating Product Pill, Progress Dots & Retailer Strip */}
        <div className="relative z-10 p-7 sm:p-8 space-y-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="space-y-4"
            >
              {/* Frosted-Glass Floating Product Price Pill */}
              <div className="inline-flex items-center gap-3 px-3 py-2 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 text-white max-w-full shadow-sm">
                <div className="w-10 h-10 rounded-xl overflow-hidden bg-white/90 shrink-0 border border-white/30">
                  <img
                    src={currentSlide.product.thumbUrl}
                    alt={currentSlide.product.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                </div>
                <div className="min-w-0 pr-1">
                  <p className="text-xs font-semibold text-white truncate leading-tight">
                    {currentSlide.product.name}{' '}
                    <span className="text-white/70 font-normal">· {currentSlide.product.unit}</span>
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-sm font-bold text-[#FFE600] tabular-nums">
                      {currentSlide.product.price}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${currentSlide.product.storeBadgeClass}`}
                    >
                      {currentSlide.product.store}
                    </span>
                  </div>
                </div>
              </div>

              {/* Headline & Subtitle */}
              <div className="space-y-1.5 max-w-md">
                <h2 className="text-2xl xl:text-3xl font-bold text-white tracking-tight leading-snug font-sans">
                  {currentSlide.headline}
                </h2>
                <p className="text-sm text-white/80 leading-relaxed font-sans">
                  {currentSlide.subtitle}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Progress Dots + Single-Line Retailer Footer */}
          <div className="pt-3 border-t border-white/15 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <p className="text-[11px] text-white/75 font-medium tracking-tight truncate">
                Checkers · Pick n Pay · Woolworths · Shoprite · SPAR · Boxer · Food Lover's
              </p>

              <div className="flex items-center gap-1.5 shrink-0" role="tablist" aria-label="Slideshow navigation">
                {SLIDES.map((slide, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`View slide ${idx + 1}: ${slide.headline}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'w-7 bg-[#FFE600]'
                          : 'w-2 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
