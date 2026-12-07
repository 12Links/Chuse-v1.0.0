import React from 'react';
import { StoreId } from '../../types';

interface StoreBrandLogoProps {
  storeId: StoreId | string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-3.5 h-3.5 text-[7px]',
  sm: 'w-4 h-4 text-[8px]',
  md: 'w-5 h-5 text-[9px]',
};

/**
 * Crisp inline vector brand emblems for South Africa's 7 major grocery chains.
 * Self-contained SVG marks ensure instant zero-network rendering on Web & Android Play Store builds.
 */
export const StoreBrandLogo: React.FC<StoreBrandLogoProps> = ({
  storeId,
  size = 'sm',
  className = '',
}) => {
  const dim = SIZE_MAP[size];

  switch (storeId) {
    case 'woolworths':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-sm bg-black text-white font-serif font-bold shrink-0 ${dim} ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3/4 h-3/4 fill-current">
            <path d="M3 6h2.4l2.7 9.1L10.8 6h2.4l2.7 9.1L18.6 6H21l-4 12h-2.3L12 9.4 9.3 18H7L3 6z" />
          </svg>
        </span>
      );

    case 'checkers':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-sm bg-[#007B7F] text-white shrink-0 ${dim} ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3/4 h-3/4 fill-none stroke-current" strokeWidth="3">
            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      );

    case 'pnp':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-sm bg-[#0033A0] text-white font-sans font-black shrink-0 ${dim} ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-4/5 h-4/5">
            <circle cx="12" cy="12" r="10" fill="#E31837" />
            <text x="12" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="900" fontFamily="sans-serif">
              PnP
            </text>
          </svg>
        </span>
      );

    case 'shoprite':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-sm bg-[#E30613] text-white shrink-0 ${dim} ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3/4 h-3/4 fill-current">
            <path d="M7 18c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM7.2 14.8l.9-1.6h7.4c.8 0 1.4-.4 1.8-1l3.6-6.5-1.7-1-3.6 6.5H8.5L5.3 4H2v2h2l3.6 7.6-1.4 2.4c-.7 1.3.2 3 1.7 3h12v-2H7.9c-.1 0-.2-.1-.1-.2z" />
          </svg>
        </span>
      );

    case 'spar':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-sm bg-[#007A33] text-white shrink-0 ${dim} ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3/4 h-3/4 fill-current">
            <path d="M12 3L4 15h5v6h6v-6h5L12 3z" />
          </svg>
        </span>
      );

    case 'foodlovers':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-sm bg-[#1B4332] text-[#95D5B2] shrink-0 ${dim} ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3/4 h-3/4 fill-current">
            <path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z" />
          </svg>
        </span>
      );

    case 'boxer':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-sm bg-[#D90429] text-[#FFE600] font-sans font-black shrink-0 ${dim} ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-4/5 h-4/5">
            <rect x="2" y="2" width="20" height="20" rx="4" fill="#D90429" />
            <text x="12" y="16.5" textAnchor="middle" fill="#FFE600" fontSize="13" fontWeight="900" fontFamily="sans-serif">
              B
            </text>
          </svg>
        </span>
      );

    default:
      return null;
  }
};
