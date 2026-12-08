import React from 'react';

interface ProductPackshotProps {
  name: string;
  category?: string;
  unit?: string;
  className?: string;
}

interface BrandTheme {
  bg: string;
  accent: string;
  text: string;
  badgeBg: string;
  badgeText: string;
  brandLabel: string;
}

const BRAND_THEMES: Array<{ match: RegExp; theme: BrandTheme }> = [
  { match: /\bclover\b/i, theme: { bg: '#004B93', accent: '#E31837', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#004B93', brandLabel: 'CLOVER' } },
  { match: /\bparmalat\b/i, theme: { bg: '#003A70', accent: '#00A3E0', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#003A70', brandLabel: 'PARMALAT' } },
  { match: /\bfirst choice\b/i, theme: { bg: '#1B365D', accent: '#D4AF37', text: '#FFFFFF', badgeBg: '#D4AF37', badgeText: '#1B365D', brandLabel: 'FIRST CHOICE' } },
  { match: /\bnulaid\b/i, theme: { bg: '#F59E0B', accent: '#92400E', text: '#1C1917', badgeBg: '#FFFFFF', badgeText: '#92400E', brandLabel: 'NULAID' } },
  { match: /\bkerrygold\b/i, theme: { bg: '#D4AF37', accent: '#065F46', text: '#064E3B', badgeBg: '#065F46', badgeText: '#FFFFFF', brandLabel: 'KERRYGOLD' } },
  { match: /\bflora\b/i, theme: { bg: '#15803D', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#14532D', brandLabel: 'FLORA' } },
  { match: /\brama\b/i, theme: { bg: '#FACC15', accent: '#DC2626', text: '#991B1B', badgeBg: '#DC2626', badgeText: '#FFFFFF', brandLabel: 'RAMA' } },
  { match: /\blancewood\b/i, theme: { bg: '#1E293B', accent: '#D97706', text: '#FFFFFF', badgeBg: '#F59E0B', badgeText: '#1E293B', brandLabel: 'LANCEWOOD' } },
  { match: /\bultra mel\b|\bdanone\b|\bnutriday\b/i, theme: { bg: '#FBBF24', accent: '#DC2626', text: '#1E3A8A', badgeBg: '#DC2626', badgeText: '#FFFFFF', brandLabel: 'DANONE' } },
  { match: /\bsasko\b/i, theme: { bg: '#1D4ED8', accent: '#DC2626', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#1E3A8A', brandLabel: 'SASKO' } },
  { match: /\balbany\b/i, theme: { bg: '#B91C1C', accent: '#F59E0B', text: '#FFFFFF', badgeBg: '#FEF3C7', badgeText: '#991B1B', brandLabel: 'ALBANY' } },
  { match: /\bblue ribbon\b/i, theme: { bg: '#1E40AF', accent: '#60A5FA', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#1E40AF', brandLabel: 'BLUE RIBBON' } },
  { match: /\btastic\b/i, theme: { bg: '#EA580C', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#C2410C', brandLabel: 'TASTIC' } },
  { match: /\bspekko\b/i, theme: { bg: '#047857', accent: '#FBBF24', text: '#FFFFFF', badgeBg: '#FBBF24', badgeText: '#064E3B', brandLabel: 'SPEKKO' } },
  { match: /\biwisa\b/i, theme: { bg: '#DC2626', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#991B1B', brandLabel: 'IWISA No.1' } },
  { match: /\bwhite star\b/i, theme: { bg: '#1E3A8A', accent: '#EF4444', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#1E3A8A', brandLabel: 'WHITE STAR' } },
  { match: /\bace\b/i, theme: { bg: '#B91C1C', accent: '#1D4ED8', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#111827', brandLabel: 'ACE' } },
  { match: /\bsnowflake\b/i, theme: { bg: '#0284C7', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#0369A1', brandLabel: 'SNOWFLAKE' } },
  { match: /\bgolden cloud\b/i, theme: { bg: '#D97706', accent: '#1E3A8A', text: '#FFFFFF', badgeBg: '#FEF3C7', badgeText: '#92400E', brandLabel: 'GOLDEN CLOUD' } },
  { match: /\bhuletts\b/i, theme: { bg: '#0369A1', accent: '#DC2626', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#0369A1', brandLabel: 'HULETTS' } },
  { match: /\bselati\b/i, theme: { bg: '#15803D', accent: '#F97316', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#14532D', brandLabel: 'SELATI' } },
  { match: /\bsunfoil\b/i, theme: { bg: '#EAB308', accent: '#15803D', text: '#14532D', badgeBg: '#15803D', badgeText: '#FFFFFF', brandLabel: 'SUNFOIL' } },
  { match: /\bkoo\b/i, theme: { bg: '#DC2626', accent: '#15803D', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#991B1B', brandLabel: 'KOO' } },
  { match: /\blucky star\b/i, theme: { bg: '#B91C1C', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#991B1B', brandLabel: 'LUCKY STAR' } },
  { match: /\ball gold\b/i, theme: { bg: '#991B1B', accent: '#F59E0B', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#7F1D1D', brandLabel: 'ALL GOLD' } },
  { match: /\bmrs.*ball/i, theme: { bg: '#78350F', accent: '#F59E0B', text: '#FEF3C7', badgeBg: '#F59E0B', badgeText: '#451A03', brandLabel: "MRS BALL'S" } },
  { match: /\bblack cat\b/i, theme: { bg: '#EA580C', accent: '#18181B', text: '#FFFFFF', badgeBg: '#18181B', badgeText: '#FACC15', brandLabel: 'BLACK CAT' } },
  { match: /\bweet-bix\b|\bbokomo\b/i, theme: { bg: '#1D4ED8', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#1E3A8A', brandLabel: 'BOKOMO' } },
  { match: /\bkellogg/i, theme: { bg: '#DC2626', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#DC2626', brandLabel: "KELLOGG'S" } },
  { match: /\bjungle\b/i, theme: { bg: '#15803D', accent: '#DC2626', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#14532D', brandLabel: 'JUNGLE' } },
  { match: /\bjacobs\b/i, theme: { bg: '#065F46', accent: '#D4AF37', text: '#FFFFFF', badgeBg: '#D4AF37', badgeText: '#064E3B', brandLabel: 'JACOBS' } },
  { match: /\bnescaf|\bricoffy\b/i, theme: { bg: '#991B1B', accent: '#F59E0B', text: '#FFFFFF', badgeBg: '#FEF3C7', badgeText: '#7F1D1D', brandLabel: 'NESCAFÉ' } },
  { match: /\bfive roses\b/i, theme: { bg: '#1E3A8A', accent: '#DC2626', text: '#FFFFFF', badgeBg: '#DC2626', badgeText: '#FFFFFF', brandLabel: 'FIVE ROSES' } },
  { match: /\bfreshpak\b/i, theme: { bg: '#B91C1C', accent: '#15803D', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#991B1B', brandLabel: 'FRESHPAK' } },
  { match: /\bcoca-cola\b|\bcoke\b/i, theme: { bg: '#DC2626', accent: '#18181B', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#DC2626', brandLabel: 'COCA-COLA' } },
  { match: /\bsprite\b/i, theme: { bg: '#16A34A', accent: '#FACC15', text: '#FFFFFF', badgeBg: '#FACC15', badgeText: '#14532D', brandLabel: 'SPRITE' } },
  { match: /\bstoney\b/i, theme: { bg: '#78350F', accent: '#F59E0B', text: '#FFFFFF', badgeBg: '#F59E0B', badgeText: '#451A03', brandLabel: 'STONEY' } },
  { match: /\boros\b/i, theme: { bg: '#F97316', accent: '#15803D', text: '#FFFFFF', badgeBg: '#FFFFFF', badgeText: '#C2410C', brandLabel: 'OROS' } },
];

function getPackageShape(name: string): 'bottle' | 'tub' | 'loaf' | 'tin' | 'bag' | 'carton' | 'box' {
  const n = name.toLowerCase();
  if (/\bmilk\b|\boil\b|\bcola\b|\bsprite\b|\bfanta\b|\bsoda\b|\bwater\b|\bjuice\b|\boros\b|\bsauce\b|\bmayo|\bvinegar\b/.test(n)) return 'bottle';
  if (/\bmargarine\b|\bbutter\b|\byoghurt\b|\bcream cheese\b|\bpeanut butter\b|\bspread\b|\bjar\b|\bcoffee\b/.test(n)) return 'tub';
  if (/\bbread\b|\broll|\bbun/.test(n)) return 'loaf';
  if (/\bbeans\b|\bpilchard|\btuna\b|\bchakalaka\b|\bsweetcorn\b|\btin\b|\bcan\b/.test(n)) return 'tin';
  if (/\brice\b|\bmaize\b|\bflour\b|\bsugar\b|\bpasta\b|\bmacaroni\b|\bspaghetti\b|\bchips\b|\bpotato/.test(n)) return 'bag';
  if (/\bcustard\b|\b1l\b/.test(n)) return 'carton';
  return 'box';
}

function getBrandTheme(name: string): BrandTheme {
  const found = BRAND_THEMES.find((b) => b.match.test(name));
  if (found) return found.theme;
  const firstWord = name.split(' ')[0]?.toUpperCase() || 'CHUSE';
  return {
    bg: '#1E293B',
    accent: '#FFE600',
    text: '#FFFFFF',
    badgeBg: '#FFE600',
    badgeText: '#0F172A',
    brandLabel: firstWord.slice(0, 12),
  };
}

function stripBrandLabel(name: string, brandLabel: string): string {
  if (!brandLabel) return name;
  const idx = name.toLowerCase().indexOf(brandLabel.toLowerCase());
  if (idx === -1) return name;
  return `${name.slice(0, idx)} ${name.slice(idx + brandLabel.length)}`;
}

function getShortDescriptor(name: string, brandLabel: string): string {
  const cleaned = stripBrandLabel(name, brandLabel)
    .replace(/\b\d+(\.\d+)?\s*(kg|g|ml|l|pk|s|pack|tray)\b/gi, '')
    .replace(/\b\d+\s*x\s*\d+\s*(g|ml|l)?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 26) || name.slice(0, 26);
}

export const ProductPackshot: React.FC<ProductPackshotProps> = ({
  name,
  unit,
  className = '',
}) => {
  const theme = getBrandTheme(name);
  const shape = getPackageShape(name);
  const descriptor = getShortDescriptor(name, theme.brandLabel);

  const shapeClasses: Record<typeof shape, string> = {
    bottle: 'w-[54px] h-[104px] rounded-t-[18px] rounded-b-[10px]',
    tub: 'w-[86px] h-[68px] rounded-t-[10px] rounded-b-[18px]',
    loaf: 'w-[96px] h-[66px] rounded-[16px]',
    tin: 'w-[68px] h-[86px] rounded-[8px]',
    bag: 'w-[78px] h-[98px] rounded-[12px]',
    carton: 'w-[62px] h-[98px] rounded-[8px]',
    box: 'w-[78px] h-[94px] rounded-[8px]',
  };

  return (
    <div
      className={`relative w-full h-full flex items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-100/90 select-none overflow-hidden ${className}`}
      aria-label={name}
    >
      {/* Subtle studio floor shadow */}
      <div className="absolute bottom-2.5 w-20 h-2.5 rounded-full bg-slate-900/10 blur-[3px]" />

      {/* Bottle cap / Lid detail */}
      {shape === 'bottle' && (
        <div
          className="absolute top-2.5 w-5 h-2.5 rounded-t-sm shadow-2xs"
          style={{ backgroundColor: theme.accent }}
        />
      )}
      {shape === 'tub' && (
        <div
          className="absolute top-[22px] w-[92px] h-2 rounded-full shadow-2xs"
          style={{ backgroundColor: theme.accent }}
        />
      )}

      {/* 3D-shaded Studio Package Body */}
      <div
        className={`relative flex flex-col items-center justify-between px-1.5 py-2 shadow-md border border-black/10 transition-transform duration-200 group-hover:scale-[1.04] ${shapeClasses[shape]}`}
        style={{
          background: `linear-gradient(135deg, ${theme.bg} 0%, ${theme.bg} 72%, rgba(0,0,0,0.22) 100%)`,
          color: theme.text,
        }}
      >
        {/* Specular studio highlight */}
        <div className="pointer-events-none absolute inset-y-1 left-1 w-1.5 rounded-full bg-white/20" />

        {/* Brand Header Pill */}
        <span
          className="px-1.5 py-[1px] rounded-[4px] text-[7.5px] font-black tracking-wider uppercase leading-tight shadow-2xs max-w-full truncate"
          style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
        >
          {theme.brandLabel}
        </span>

        {/* Product Variant Descriptor */}
        <span className="text-[8px] font-bold text-center leading-[1.1] line-clamp-2 px-0.5 opacity-95">
          {descriptor}
        </span>

        {/* Net Weight / Volume Stamp */}
        <span
          className="text-[7.5px] font-extrabold px-1.5 py-[0.5px] rounded-full bg-black/25 text-white tracking-tight"
        >
          {unit || ''}
        </span>
      </div>
    </div>
  );
};
