import React from 'react';

interface ChuseLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ChuseLogoProps['size']>, string> = {
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

/**
 * Official Chuse brand mark using the real circular yellow logo asset.
 */
export function ChuseLogo({ size = 'md', className = '' }: ChuseLogoProps) {
  return (
    <img
      src="/icons/playstore.png"
      alt="Chuse"
      className={`${SIZE_CLASSES[size]} rounded-full object-contain shrink-0 select-none ${className}`}
      draggable={false}
    />
  );
}
