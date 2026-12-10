import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { SAMSUNG_EASE } from '../lib/motion';
import { ChuseLogo } from './ui/ChuseLogo';

interface AuthScene {
  id: 'split' | 'wallet' | 'timing';
  headline: string;
  subtitle: string;
}

const SCENES: AuthScene[] = [
  {
    id: 'split',
    headline: 'Shop smarter across 7 South African stores.',
    subtitle:
      'Sync your baskets, split-store savings, and live delivery vs in-store pricing across phone and desktop.',
  },
  {
    id: 'wallet',
    headline: 'Your loyalty wallet, always factored in.',
    subtitle:
      'Link Xtra Savings, Smart Shopper, and WRewards once to unlock member-only shelf prices and till barcodes.',
  },
  {
    id: 'timing',
    headline: 'Catch real 30-day price lows automatically.',
    subtitle:
      'Track everyday staples like milk, bread, eggs, and cooking oil and get alerted when prices drop.',
  },
];

const AUTO_ADVANCE_MS = 6000;

export function SignUpCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SCENES.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      x: Number((-ny * 7).toFixed(2)),
      y: Number((nx * 9).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setIsPaused(false);
    setTilt({ x: 0, y: 0 });
  };

  const currentScene = SCENES[activeIndex];

  return (
    <div className="h-full w-full p-4 bg-[var(--surface)] font-sans">
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="apple-black-glass h-full w-full rounded-[24px] overflow-hidden flex flex-col justify-between p-7 xl:p-9 select-none"
      >
        {/* Top Row: Real Chuse Logo only (no AI status pill) */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <ChuseLogo size="lg" />
        </div>

        {/* Centerpiece: Interactive 3D Perspective Stage */}
        <div className="relative z-10 my-auto py-6 chuse-3d-viewport flex items-center justify-center">
          <div
            className="chuse-3d-stage w-full max-w-[490px] h-[290px] relative transition-transform duration-300 ease-out"
            style={{
              transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            }}
          >
            <AnimatePresence mode="wait">
              {currentScene.id === 'split' && (
                <motion.div
                  key="scene-split"
                  initial={{ opacity: 0, rotateY: -14, y: 14, scale: 0.96 }}
                  animate={{ opacity: 1, rotateY: 0, y: 0, scale: 1 }}
                  exit={{ opacity: 0, rotateY: 14, y: -10, scale: 0.96 }}
                  transition={{ duration: 0.45, ease: SAMSUNG_EASE }}
                  className="chuse-3d-stage relative w-full h-full"
                >
                  {/* Back 3D Card: Loyalty Wallet Mini (Apple Smoked Dark Glass) */}
                  <div
                    className="apple-dark-glass-card absolute right-0 top-0 w-[236px] rounded-2xl p-4"
                    style={{
                      transform: 'translateZ(-32px) rotateX(9deg) rotateY(-18deg) rotateZ(3deg)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-[#007A78] text-white">
                        Checkers
                      </span>
                      <span className="text-[10px] font-semibold text-[#FFE600]">Linked</span>
                    </div>
                    <p className="text-sm font-bold text-white font-display mt-2.5">
                      Xtra Savings Wallet
                    </p>
                    <p className="text-[11px] text-white/60 mt-0.5">Member pricing auto-applied</p>
                  </div>

                  {/* Front Main 3D Card: Smart Basket Split */}
                  <div
                    className="absolute left-0 top-[68px] w-[340px] xl:w-[356px] rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-[0_26px_48px_-12px_rgba(0,0,0,0.65)]"
                    style={{
                      transform: 'translateZ(36px) rotateX(6deg) rotateY(10deg) rotateZ(-1.5deg)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold tracking-[0.06em] uppercase text-[#6B7280]">
                        Smart Basket Split
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#FFE600] text-[#0A0A0A] tabular-nums">
                        Save R142 (-18%)
                      </span>
                    </div>
                    <p className="text-[28px] font-extrabold text-[#0A0A0A] font-display tracking-tight tabular-nums leading-tight mt-2">
                      R367.70
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      6 essentials split across 2 nearby stores
                    </p>

                    <div className="grid grid-cols-2 gap-2.5 mt-4">
                      <div className="rounded-xl bg-[#F8F9FA] border border-[#E5E7EB] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0A0A0A]">
                          <span className="w-2 h-2 rounded-full bg-[#007A78]" />
                          Checkers
                        </div>
                        <p className="text-xs font-bold text-[#0A0A0A] tabular-nums mt-1">
                          R218.50 · 4 items
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F8F9FA] border border-[#E5E7EB] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0A0A0A]">
                          <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
                          Boxer
                        </div>
                        <p className="text-xs font-bold text-[#0A0A0A] tabular-nums mt-1">
                          R149.20 · 2 items
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Front Z-Plane Floating Pill (Apple Smoked Black Glass) */}
                  <div
                    className="apple-dark-glass-pill absolute right-6 bottom-2 inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[11px] font-semibold text-white"
                    style={{
                      transform: 'translateZ(72px) rotateX(4deg) rotateY(-8deg) rotateZ(1.5deg)',
                    }}
                  >
                    <span>30-day low verified</span>
                    <span className="w-2 h-2 rounded-full bg-[#FFE600]" />
                  </div>
                </motion.div>
              )}

              {currentScene.id === 'wallet' && (
                <motion.div
                  key="scene-wallet"
                  initial={{ opacity: 0, rotateY: -14, y: 14, scale: 0.96 }}
                  animate={{ opacity: 1, rotateY: 0, y: 0, scale: 1 }}
                  exit={{ opacity: 0, rotateY: 14, y: -10, scale: 0.96 }}
                  transition={{ duration: 0.45, ease: SAMSUNG_EASE }}
                  className="chuse-3d-stage relative w-full h-full flex items-center justify-center"
                >
                  {[
                    {
                      title: 'Checkers Xtra Savings',
                      masked: '•••• 4821',
                      accent: '#007A78',
                      style: 'translateZ(-24px) translateX(-118px) translateY(16px) rotateX(9deg) rotateY(18deg) rotateZ(-5deg)',
                    },
                    {
                      title: 'Pick n Pay Smart Shopper',
                      masked: '•••• 9104',
                      accent: '#0B2B6B',
                      style: 'translateZ(-24px) translateX(118px) translateY(16px) rotateX(9deg) rotateY(-18deg) rotateZ(5deg)',
                    },
                    {
                      title: 'Woolworths WRewards',
                      masked: '•••• 7732',
                      accent: '#111827',
                      style: 'translateZ(46px) translateY(-4px) rotateX(5deg) rotateY(0deg)',
                    },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className="absolute w-[224px] rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden shadow-[0_24px_42px_-12px_rgba(0,0,0,0.48)]"
                      style={{ transform: card.style }}
                    >
                      <div className="h-2 w-full" style={{ backgroundColor: card.accent }} />
                      <div className="p-4 space-y-5">
                        <div className="space-y-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#059669]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
                            Linked
                          </span>
                          <p className="text-sm font-bold text-[#111827] font-display leading-snug">
                            {card.title}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
                          <span className="text-xs font-medium text-[#6B7280] tabular-nums">
                            {card.masked}
                          </span>
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#111827] text-white">
                            Barcode
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}

              {currentScene.id === 'timing' && (
                <motion.div
                  key="scene-timing"
                  initial={{ opacity: 0, rotateY: -14, y: 14, scale: 0.96 }}
                  animate={{ opacity: 1, rotateY: 0, y: 0, scale: 1 }}
                  exit={{ opacity: 0, rotateY: 14, y: -10, scale: 0.96 }}
                  transition={{ duration: 0.45, ease: SAMSUNG_EASE }}
                  className="chuse-3d-stage relative w-full h-full flex items-center justify-center"
                >
                  <div
                    className="w-[348px] rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-[0_26px_48px_-12px_rgba(0,0,0,0.5)]"
                    style={{
                      transform: 'translateZ(36px) rotateX(7deg) rotateY(-10deg) rotateZ(1deg)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#059669] bg-emerald-50 px-2.5 py-0.5 rounded-full">
                        30-Day Low Alert
                      </span>
                      <span className="text-xs font-bold text-[#0A0A0A] bg-[#FFE600] px-2.5 py-0.5 rounded-full tabular-nums">
                        -14% drop
                      </span>
                    </div>
                    <p className="text-base font-bold text-[#111827] font-display mt-3">
                      Albany Superior White 700g
                    </p>
                    <div className="flex items-baseline justify-between mt-1">
                      <span className="text-2xl font-extrabold text-[#111827] font-display tabular-nums">
                        R17.99
                      </span>
                      <span className="text-xs text-[#6B7280] tabular-nums">
                        30-day avg R20.99 · Shoprite
                      </span>
                    </div>
                    {/* Crisp 30-day price bar sparkline */}
                    <div className="flex items-end gap-1.5 h-12 mt-4 pt-2 border-t border-[#E5E7EB]">
                      {[72, 78, 76, 84, 80, 74, 68, 42].map((h, i) => (
                        <div
                          key={i}
                          className={`flex-1 rounded-t-md ${
                            i === 7 ? 'bg-[#059669]' : 'bg-[#E5E7EB]'
                          }`}
                          style={{ height: `${h}%` }}
                        />
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Bottom Editorial Copy + Animated Progress Dots */}
        <div className="relative z-10 space-y-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentScene.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.3, ease: SAMSUNG_EASE }}
              className="space-y-1.5 max-w-md"
            >
              <h2 className="text-2xl xl:text-[28px] font-extrabold text-white tracking-[-0.03em] leading-tight font-display">
                {currentScene.headline}
              </h2>
              <p className="text-xs sm:text-[13px] text-[#9CA3AF] leading-relaxed">
                {currentScene.subtitle}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-4">
            <p className="text-[11px] text-white/60 font-medium tracking-tight truncate">
              Checkers · Pick n Pay · Woolworths · Shoprite · SPAR · Boxer · Food Lover&apos;s
            </p>

            <div
              className="flex items-center gap-1.5 shrink-0"
              role="tablist"
              aria-label="Feature highlights"
            >
              {SCENES.map((scene, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={scene.headline}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      isActive ? 'w-7 bg-[#FFE600]' : 'w-2 bg-white/30 hover:bg-white/60'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
