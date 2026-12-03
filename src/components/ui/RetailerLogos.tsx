import React from 'react';
import { StoreId, LoyaltyRetailerKey } from '../../types';

export function StoreBrandLogo({
  storeId,
  size = 'md',
}: {
  storeId: StoreId;
  size?: 'sm' | 'md';
}) {
  const dims = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs';

  switch (storeId) {
    case 'woolworths':
      return (
        <div
          className={`${dims} rounded-xl bg-neutral-950 text-white font-serif font-bold flex items-center justify-center tracking-tighter shrink-0 border border-neutral-800 shadow-xs`}
          title="Woolworths"
        >
          W
        </div>
      );
    case 'checkers':
      return (
        <div
          className={`${dims} rounded-xl bg-[#007A78] text-white font-sans font-black flex items-center justify-center shrink-0 shadow-xs relative overflow-hidden`}
          title="Checkers"
        >
          <span className="relative z-10">C</span>
          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#E31C23] rounded-tl-md" />
        </div>
      );
    case 'pnp':
      return (
        <div
          className={`${dims} rounded-xl bg-[#003366] text-white font-sans font-extrabold flex items-center justify-center shrink-0 shadow-xs relative overflow-hidden`}
          title="Pick n Pay"
        >
          <span className="tracking-tighter">
            P<span className="text-[#E6005C]">n</span>P
          </span>
        </div>
      );
    case 'shoprite':
      return (
        <div
          className={`${dims} rounded-xl bg-[#E31C23] text-white font-sans font-black flex items-center justify-center shrink-0 shadow-xs`}
          title="Shoprite"
        >
          <span className="tracking-tight">SR</span>
        </div>
      );
    case 'spar':
      return (
        <div
          className={`${dims} rounded-xl bg-[#007A33] text-white font-sans font-black flex items-center justify-center shrink-0 shadow-xs border-b-2 border-[#E31C23]`}
          title="SPAR"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
            <path d="M12 3L5 14h4.5L6 20h12l-3.5-6H19L12 3z" />
          </svg>
        </div>
      );
    case 'foodlovers':
      return (
        <div
          className={`${dims} rounded-xl bg-[#1B4332] text-[#F4D35E] font-serif font-extrabold flex items-center justify-center shrink-0 shadow-xs`}
          title="Food Lover's Market"
        >
          FL
        </div>
      );
    case 'boxer':
      return (
        <div
          className={`${dims} rounded-xl bg-[#D90429] text-[#FFD60A] font-sans font-black flex items-center justify-center shrink-0 shadow-xs`}
          title="Boxer Superstores"
        >
          BX
        </div>
      );
    default:
      return (
        <div
          className={`${dims} rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center shrink-0`}
        >
          {String(storeId).slice(0, 2).toUpperCase()}
        </div>
      );
  }
}

export function LoyaltyCardMiniArt({
  retailerKey,
  verified,
}: {
  retailerKey: LoyaltyRetailerKey;
  verified: boolean;
}) {
  const cardStyles: Record<
    LoyaltyRetailerKey,
    { bg: string; accent: string; chip: string; mark: string; text: string }
  > = {
    checkers: {
      bg: 'from-[#007A78] to-[#004E4C]',
      accent: 'bg-[#E31C23]',
      chip: 'bg-teal-200/30',
      mark: 'XTRA',
      text: 'text-white',
    },
    pnp: {
      bg: 'from-[#003366] to-[#001F4D]',
      accent: 'bg-[#E6005C]',
      chip: 'bg-sky-200/30',
      mark: 'SMART',
      text: 'text-white',
    },
    woolworths: {
      bg: 'from-neutral-900 to-neutral-800',
      accent: 'bg-[#D4AF37]',
      chip: 'bg-amber-200/25',
      mark: 'WREWARDS',
      text: 'text-white',
    },
    shoprite: {
      bg: 'from-[#E31C23] to-[#A61117]',
      accent: 'bg-[#FFE600]',
      chip: 'bg-white/25',
      mark: 'XTRA',
      text: 'text-white',
    },
    spar: {
      bg: 'from-[#007A33] to-[#004D20]',
      accent: 'bg-[#E31C23]',
      chip: 'bg-emerald-200/30',
      mark: 'REWARDS',
      text: 'text-white',
    },
    foodlovers: {
      bg: 'from-[#1B4332] to-[#081C15]',
      accent: 'bg-[#F4D35E]',
      chip: 'bg-amber-200/25',
      mark: 'FRESH',
      text: 'text-[#F4D35E]',
    },
    boxer: {
      bg: 'from-[#D90429] to-[#9B001D]',
      accent: 'bg-[#FFD60A]',
      chip: 'bg-yellow-200/30',
      mark: 'BOXER',
      text: 'text-[#FFD60A]',
    },
  };

  const style = cardStyles[retailerKey];

  return (
    <div
      className={`w-14 h-9 rounded-lg bg-gradient-to-br ${style.bg} p-1.5 flex flex-col justify-between relative overflow-hidden shrink-0 shadow-xs border ${
        verified ? 'border-emerald-400/80' : 'border-black/10 opacity-85'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`w-2.5 h-1.5 rounded-[2px] ${style.chip}`} />
        <span className={`w-1.5 h-1.5 rounded-full ${style.accent}`} />
      </div>
      <span
        className={`text-[7px] font-black tracking-wider leading-none uppercase ${style.text}`}
      >
        {style.mark}
      </span>
    </div>
  );
}