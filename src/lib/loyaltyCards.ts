export type LoyaltyRetailerId = 'boxer' | 'spar' | 'shoprite' | 'pnp' | 'checkers';
export type BarcodeSymbology = 'CODE128' | 'EAN13';

export interface RetailerCardRule {
  id: LoyaltyRetailerId;
  name: string;
  programName: string;
  symbology: BarcodeSymbology;
  expectedLength: number;
  prefixes: string[];
  formatDisplay: (digits: string) => string;
}

export const LOYALTY_CARD_RULES: Record<LoyaltyRetailerId, RetailerCardRule> = {
  boxer: {
    id: 'boxer',
    name: 'Boxer',
    programName: 'Boxer Rewards Club',
    symbology: 'CODE128',
    expectedLength: 16,
    prefixes: ['7556'], // e.g. 7556000768863055 (ignores 8-digit 04226776 batch code)
    formatDisplay: (d) => d.replace(/(\d{4})(?=\d)/g, '$1 '),
  },
  spar: {
    id: 'spar',
    name: 'SPAR',
    programName: 'SPAR Rewards',
    symbology: 'EAN13',
    expectedLength: 13,
    prefixes: ['889'], // e.g. 889 729 388 4859
    formatDisplay: (d) => `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`,
  },
  shoprite: {
    id: 'shoprite',
    name: 'Shoprite',
    programName: 'Xtra Savings',
    symbology: 'CODE128',
    expectedLength: 16,
    prefixes: ['9710'], // e.g. 9710 0851 7248 0967 (ignores 7-digit 2247097 bottom barcode)
    formatDisplay: (d) => d.replace(/(\d{4})(?=\d)/g, '$1 '),
  },
  checkers: {
    id: 'checkers',
    name: 'Checkers',
    programName: 'Xtra Savings',
    symbology: 'CODE128',
    expectedLength: 16,
    prefixes: ['9710', '9711'],
    formatDisplay: (d) => d.replace(/(\d{4})(?=\d)/g, '$1 '),
  },
  pnp: {
    id: 'pnp',
    name: 'Pick n Pay',
    programName: 'Smart Shopper',
    symbology: 'CODE128',
    expectedLength: 16,
    prefixes: ['6001', '6009', '9000'],
    formatDisplay: (d) => d.replace(/(\d{4})(?=\d)/g, '$1 '),
  },
};

/**
 * Validates raw scanner output against retailer prefix & digit length.
 * Rejects secondary batch/serial barcodes automatically.
 */
export function matchLoyaltyBarcode(
  rawValue: string,
  selectedRetailer?: LoyaltyRetailerId
): { retailer: RetailerCardRule; cardNumber: string } | null {
  const digits = rawValue.replace(/\D/g, '');
  if (!digits) return null;

  const candidates = selectedRetailer
    ? [LOYALTY_CARD_RULES[selectedRetailer]]
    : Object.values(LOYALTY_CARD_RULES);

  for (const rule of candidates) {
    if (
      digits.length === rule.expectedLength &&
      rule.prefixes.some((prefix) => digits.startsWith(prefix))
    ) {
      return { retailer: rule, cardNumber: digits };
    }
  }
  return null;
}