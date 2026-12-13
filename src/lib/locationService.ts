import { SUPERMARKET_BRANCHES, SupermarketBranch } from '../data/supermarketBranches';
import { StoreId } from '../types';

export interface UserCoordinates {
  lat: number;
  lng: number;
  accuracy?: number;
  suburbName?: string;
  streetAddress?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  timestamp?: number;
  samples?: number;
  source?: 'gps' | 'saved' | 'default';
}

export interface ReverseGeocodeResult {
  ok: boolean;
  suburb: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
  countryCode?: string;
  displayAddress: string;
  source?: string;
}

export interface LocationAccuracyInfo {
  tier: 'high' | 'medium' | 'low' | 'unknown';
  label: string;
  metersText: string;
}

export interface GPSRequestOptions {
  /** Target horizontal accuracy in meters to finish early (default: 25m) */
  desiredAccuracyMeters?: number;
  /** Maximum refinement window in milliseconds (default: 9000ms) */
  maxWaitMs?: number;
  /** Live callback invoked whenever a more accurate GPS sample arrives */
  onProgress?: (coords: UserCoordinates) => void;
  /** If true, falls back to coarse network fix when high-accuracy times out with 0 samples */
  allowCoarseFallback?: boolean;
}

export interface BranchWithDistance extends SupermarketBranch {
  distanceKm: number;
  distanceFormatted: string;
  isOpenNow: boolean;
  openStatusLabel: string;
  /** True when no branch was within the requested maxDistanceKm and this came from the regional fallback */
  isOutsideRadius?: boolean;
}

export interface SuburbEntry {
  suburb: string;
  postalCode: string;
  province: string;
  hub: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export interface SuburbWithDistance extends SuburbEntry {
  distanceKm: number;
  distanceFormatted: string;
}

export interface ResolvedLocation {
  suburb: string;
  streetAddress?: string;
  postalCode: string;
  province: string;
  hub: string;
  branch: BranchWithDistance | null;
  distanceFormatted?: string;
  isRegionalFallback: boolean;
  reverseGeocoded?: boolean;
}

export type GeolocationStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable' | 'timeout';

export const SA_PROVINCES = [
  'Gauteng',
  'KwaZulu-Natal',
  'Western Cape',
  'Eastern Cape',
  'Free State',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape'
] as const;

const PROVINCE_ALIASES: Record<string, string[]> = {
  Gauteng: ['gp', 'jhb', 'joburg', 'pta'],
  'KwaZulu-Natal': ['kzn', 'natal', 'dbn', 'pmb'],
  'Western Cape': ['wc', 'cpt'],
  'Eastern Cape': ['ec', 'pe', 'el'],
  'Free State': ['fs', 'bfn', 'bloem'],
  Limpopo: ['lp'],
  Mpumalanga: ['mp'],
  'North West': ['nw'],
  'Northern Cape': ['nc']
};

/**
 * Comprehensive South African suburbs, cities, and regional towns across all 9 provinces
 */
export const SA_SUBURBS: SuburbEntry[] = [
  // Gauteng - Pretoria & Joburg
  { suburb: 'Hatfield', postalCode: '0083', province: 'Gauteng', hub: 'Pretoria Central', lat: -25.7502, lng: 28.2384, aliases: ['pta', 'tshwane'] },
  { suburb: 'Brooklyn', postalCode: '0181', province: 'Gauteng', hub: 'Pretoria East', lat: -25.7725, lng: 28.2355, aliases: ['pta'] },
  { suburb: 'Menlyn Park', postalCode: '0081', province: 'Gauteng', hub: 'Pretoria East', lat: -25.7828, lng: 28.2755, aliases: ['menlyn', 'pta'] },
  { suburb: 'Centurion Mall', postalCode: '0157', province: 'Gauteng', hub: 'Centurion', lat: -25.8596, lng: 28.1895, aliases: ['centurion'] },
  { suburb: 'Sandton City', postalCode: '2196', province: 'Gauteng', hub: 'Johannesburg', lat: -26.1076, lng: 28.0526, aliases: ['sandton', 'jhb', 'joburg'] },
  { suburb: 'Fourways Hyper', postalCode: '2055', province: 'Gauteng', hub: 'Johannesburg North', lat: -26.0177, lng: 28.0062, aliases: ['fourways', 'jhb'] },
  { suburb: 'Rosebank Mall', postalCode: '2196', province: 'Gauteng', hub: 'Johannesburg', lat: -26.1462, lng: 28.0415, aliases: ['rosebank', 'jhb'] },
  { suburb: 'Bryanston', postalCode: '2191', province: 'Gauteng', hub: 'Johannesburg North', lat: -26.0712, lng: 28.0289, aliases: ['jhb'] },
  { suburb: 'Midrand', postalCode: '1685', province: 'Gauteng', hub: 'Johannesburg North', lat: -25.9992, lng: 28.1263, aliases: ['waterfall', 'mall of africa'] },
  { suburb: 'Randburg', postalCode: '2194', province: 'Gauteng', hub: 'Johannesburg North', lat: -26.0936, lng: 28.0064 },
  { suburb: 'Soweto', postalCode: '1804', province: 'Gauteng', hub: 'Johannesburg South', lat: -26.2678, lng: 27.8585, aliases: ['maponya', 'orlando', 'diepkloof'] },
  { suburb: 'Boksburg', postalCode: '1459', province: 'Gauteng', hub: 'Ekurhuleni', lat: -26.2120, lng: 28.2596, aliases: ['east rand'] },
  { suburb: 'Kempton Park', postalCode: '1619', province: 'Gauteng', hub: 'Ekurhuleni', lat: -26.1003, lng: 28.2305, aliases: ['east rand'] },
  { suburb: 'Vereeniging', postalCode: '1939', province: 'Gauteng', hub: 'Vaal Triangle', lat: -26.6731, lng: 27.9262, aliases: ['vaal', 'vanderbijlpark'] },

  // Western Cape
  { suburb: 'V&A Waterfront', postalCode: '8001', province: 'Western Cape', hub: 'Cape Town Central', lat: -33.9036, lng: 18.4205, aliases: ['cpt', 'waterfront'] },
  { suburb: 'Camps Bay', postalCode: '8005', province: 'Western Cape', hub: 'Atlantic Seaboard', lat: -33.9515, lng: 18.3776, aliases: ['cpt'] },
  { suburb: 'Sea Point', postalCode: '8005', province: 'Western Cape', hub: 'Atlantic Seaboard', lat: -33.9189, lng: 18.3882, aliases: ['cpt'] },
  { suburb: 'Century City', postalCode: '7441', province: 'Western Cape', hub: 'Cape Town Northern', lat: -33.8925, lng: 18.5126, aliases: ['canal walk', 'cpt'] },
  { suburb: 'Stellenbosch Square', postalCode: '7600', province: 'Western Cape', hub: 'Winelands', lat: -33.9722, lng: 18.8473, aliases: ['stellenbosch', 'stellies'] },
  { suburb: 'Claremont', postalCode: '7708', province: 'Western Cape', hub: 'Southern Suburbs', lat: -33.9806, lng: 18.4650, aliases: ['cavendish', 'cpt'] },
  { suburb: 'Bellville', postalCode: '7530', province: 'Western Cape', hub: 'Cape Town Northern', lat: -33.9000, lng: 18.6294, aliases: ['tygervalley'] },
  { suburb: 'Somerset West', postalCode: '7130', province: 'Western Cape', hub: 'Helderberg', lat: -34.0833, lng: 18.8500, aliases: ['strand'] },
  { suburb: 'Paarl', postalCode: '7646', province: 'Western Cape', hub: 'Winelands', lat: -33.7342, lng: 18.9621 },
  { suburb: 'George', postalCode: '6529', province: 'Western Cape', hub: 'Garden Route', lat: -33.9794, lng: 22.4926, aliases: ['knysna', 'mossel bay'] },
  { suburb: 'Worcester', postalCode: '6850', province: 'Western Cape', hub: 'Breede Valley', lat: -33.6465, lng: 19.4485 },

  // KwaZulu-Natal - Metro & Regional Towns
  { suburb: 'Umhlanga Gateway', postalCode: '4319', province: 'KwaZulu-Natal', hub: 'Durban North', lat: -29.7255, lng: 31.0662, aliases: ['umhlanga', 'gateway', 'kzn', 'dbn'] },
  { suburb: 'Durban North', postalCode: '4051', province: 'KwaZulu-Natal', hub: 'Durban', lat: -29.7845, lng: 31.0365, aliases: ['kzn', 'dbn'] },
  { suburb: 'Durban Central', postalCode: '4001', province: 'KwaZulu-Natal', hub: 'Durban', lat: -29.8558, lng: 31.0282, aliases: ['durban cbd', 'kzn', 'dbn'] },
  { suburb: 'Ballito Junction', postalCode: '4399', province: 'KwaZulu-Natal', hub: 'North Coast', lat: -29.5356, lng: 31.2112, aliases: ['ballito', 'kzn'] },
  { suburb: 'Westville', postalCode: '3629', province: 'KwaZulu-Natal', hub: 'Durban West', lat: -29.8350, lng: 30.9278, aliases: ['pavilion', 'kzn'] },
  { suburb: 'Pinetown', postalCode: '3610', province: 'KwaZulu-Natal', hub: 'Durban West', lat: -29.8165, lng: 30.8580, aliases: ['kzn', 'pine crest'] },
  { suburb: 'Amanzimtoti', postalCode: '4126', province: 'KwaZulu-Natal', hub: 'Durban South', lat: -30.0258, lng: 30.8965, aliases: ['toti', 'galleria', 'kzn'] },
  { suburb: 'Hillcrest', postalCode: '3610', province: 'KwaZulu-Natal', hub: 'Upper Highway', lat: -29.7833, lng: 30.7667, aliases: ['kloof', 'kzn'] },
  { suburb: 'Pietermaritzburg', postalCode: '3201', province: 'KwaZulu-Natal', hub: 'uMgungundlovu', lat: -29.5912, lng: 30.3802, aliases: ['pmb', 'maritzburg', 'midlands mall', 'hayfields', 'kzn'] },
  { suburb: 'Howick', postalCode: '3290', province: 'KwaZulu-Natal', hub: 'KZN Midlands', lat: -29.4779, lng: 30.2306, aliases: ['hilton', 'midlands', 'kzn'] },
  { suburb: 'Ladysmith', postalCode: '3370', province: 'KwaZulu-Natal', hub: 'uThukela', lat: -28.5594, lng: 29.7820, aliases: ['umnambithi', 'the oval', 'san marco', 'kzn'] },
  { suburb: 'Newcastle', postalCode: '2940', province: 'KwaZulu-Natal', hub: 'Amajuba', lat: -27.7685, lng: 29.9325, aliases: ['madadeni', 'osizweni', 'kzn'] },
  { suburb: 'Estcourt', postalCode: '3310', province: 'KwaZulu-Natal', hub: 'uThukela', lat: -29.0056, lng: 29.8732, aliases: ['wembezi', 'kzn'] },
  { suburb: 'Dundee', postalCode: '3000', province: 'KwaZulu-Natal', hub: 'uMzinyathi', lat: -28.1667, lng: 30.2333, aliases: ['glencoe', 'kzn'] },
  { suburb: 'Vryheid', postalCode: '3100', province: 'KwaZulu-Natal', hub: 'Zululand', lat: -27.7695, lng: 30.7917, aliases: ['abaqulusi', 'kzn'] },
  { suburb: 'Richards Bay', postalCode: '3900', province: 'KwaZulu-Natal', hub: 'King Cetshwayo', lat: -28.7538, lng: 32.0496, aliases: ['boardwalk inkwazi', 'zululand', 'kzn'] },
  { suburb: 'Empangeni', postalCode: '3880', province: 'KwaZulu-Natal', hub: 'King Cetshwayo', lat: -28.7484, lng: 31.8946, aliases: ['esikhawini', 'zululand', 'kzn'] },
  { suburb: 'Port Shepstone', postalCode: '4240', province: 'KwaZulu-Natal', hub: 'South Coast', lat: -30.7414, lng: 30.4550, aliases: ['shelly beach', 'margate', 'uvongo', 'kzn'] },
  { suburb: 'Margate', postalCode: '4275', province: 'KwaZulu-Natal', hub: 'South Coast', lat: -30.8636, lng: 30.3705, aliases: ['hibiscus coast', 'kzn'] },
  { suburb: 'KwaDukuza', postalCode: '4450', province: 'KwaZulu-Natal', hub: 'iLembe', lat: -29.3281, lng: 31.2895, aliases: ['stanger', 'kzn'] },
  { suburb: 'Kokstad', postalCode: '4700', province: 'KwaZulu-Natal', hub: 'Harry Gwala', lat: -30.5472, lng: 29.4241, aliases: ['east griqualand', 'kzn'] },
  { suburb: 'Bergville', postalCode: '3350', province: 'KwaZulu-Natal', hub: 'uThukela', lat: -28.7322, lng: 29.3545, aliases: ['drakensberg', 'winterton', 'kzn'] },
  { suburb: 'Greytown', postalCode: '3250', province: 'KwaZulu-Natal', hub: 'uMzinyathi', lat: -29.0642, lng: 30.5928, aliases: ['kzn'] },
  { suburb: 'Ulundi', postalCode: '3838', province: 'KwaZulu-Natal', hub: 'Zululand', lat: -28.3352, lng: 31.4162, aliases: ['kzn'] },
  { suburb: 'Eshowe', postalCode: '3815', province: 'KwaZulu-Natal', hub: 'King Cetshwayo', lat: -28.8865, lng: 31.4699, aliases: ['kzn'] },
  { suburb: 'Scottburgh', postalCode: '4180', province: 'KwaZulu-Natal', hub: 'South Coast', lat: -30.2867, lng: 30.7532, aliases: ['umkomaas', 'kzn'] },
  { suburb: 'Mooi River', postalCode: '3300', province: 'KwaZulu-Natal', hub: 'KZN Midlands', lat: -29.2082, lng: 29.9946, aliases: ['kzn'] },

  // Eastern Cape
  { suburb: 'Summerstrand', postalCode: '6001', province: 'Eastern Cape', hub: 'Gqeberha', lat: -33.9845, lng: 25.6582, aliases: ['port elizabeth', 'pe', 'boardwalk'] },
  { suburb: 'Walmer', postalCode: '6070', province: 'Eastern Cape', hub: 'Gqeberha', lat: -33.9782, lng: 25.5788, aliases: ['port elizabeth', 'pe'] },
  { suburb: 'Beacon Bay', postalCode: '5241', province: 'Eastern Cape', hub: 'East London', lat: -32.9585, lng: 27.9438, aliases: ['east london', 'buffalo city', 'el'] },
  { suburb: 'Mthatha', postalCode: '5099', province: 'Eastern Cape', hub: 'OR Tambo', lat: -31.5920, lng: 28.7985, aliases: ['umtata'] },
  { suburb: 'Makhanda', postalCode: '6139', province: 'Eastern Cape', hub: 'Sarah Baartman', lat: -33.3042, lng: 26.5328, aliases: ['grahamstown'] },
  { suburb: 'Komani', postalCode: '5320', province: 'Eastern Cape', hub: 'Chris Hani', lat: -31.8976, lng: 26.8753, aliases: ['queenstown'] },
  { suburb: 'Jeffreys Bay', postalCode: '6330', province: 'Eastern Cape', hub: 'Kouga', lat: -34.0507, lng: 24.9102, aliases: ['jbay'] },

  // Free State
  { suburb: 'Westdene', postalCode: '9301', province: 'Free State', hub: 'Bloemfontein', lat: -29.1095, lng: 26.1965, aliases: ['bloem', 'bfn', 'mangaung', 'brandwag'] },
  { suburb: 'Welkom', postalCode: '9459', province: 'Free State', hub: 'Lejweleputswa', lat: -27.9774, lng: 26.7310, aliases: ['goldfields'] },
  { suburb: 'Bethlehem', postalCode: '9701', province: 'Free State', hub: 'Thabo Mofutsanyana', lat: -28.2308, lng: 28.3071 },
  { suburb: 'Harrismith', postalCode: '9880', province: 'Free State', hub: 'Thabo Mofutsanyana', lat: -28.2728, lng: 29.1295 },
  { suburb: 'Kroonstad', postalCode: '9500', province: 'Free State', hub: 'Fezile Dabi', lat: -27.6504, lng: 27.2349 },
  { suburb: 'Sasolburg', postalCode: '1947', province: 'Free State', hub: 'Fezile Dabi', lat: -26.8136, lng: 27.8169 },

  // Limpopo
  { suburb: 'Polokwane', postalCode: '0699', province: 'Limpopo', hub: 'Capricorn', lat: -23.8768, lng: 29.5059, aliases: ['pietersburg', 'mall of the north', 'bendor'] },
  { suburb: 'Tzaneen', postalCode: '0850', province: 'Limpopo', hub: 'Mopani', lat: -23.8332, lng: 30.1635 },
  { suburb: 'Mokopane', postalCode: '0600', province: 'Limpopo', hub: 'Waterberg', lat: -24.1944, lng: 29.0097, aliases: ['potgietersrus'] },
  { suburb: 'Thohoyandou', postalCode: '0950', province: 'Limpopo', hub: 'Vhembe', lat: -22.9456, lng: 30.4850 },
  { suburb: 'Lephalale', postalCode: '0555', province: 'Limpopo', hub: 'Waterberg', lat: -23.6665, lng: 27.7448, aliases: ['ellisras'] },

  // Mpumalanga
  { suburb: 'Mbombela', postalCode: '1200', province: 'Mpumalanga', hub: 'Ehlanzeni', lat: -25.4754, lng: 30.9612, aliases: ['nelspruit', 'ilanga'] },
  { suburb: 'eMalahleni', postalCode: '1035', province: 'Mpumalanga', hub: 'Nkangala', lat: -25.8842, lng: 29.2610, aliases: ['witbank', 'highveld mall'] },
  { suburb: 'Middelburg', postalCode: '1050', province: 'Mpumalanga', hub: 'Nkangala', lat: -25.7751, lng: 29.4648 },
  { suburb: 'Secunda', postalCode: '2302', province: 'Mpumalanga', hub: 'Gert Sibande', lat: -26.5158, lng: 29.1914 },
  { suburb: 'Ermelo', postalCode: '2351', province: 'Mpumalanga', hub: 'Gert Sibande', lat: -26.5333, lng: 29.9833 },

  // North West
  { suburb: 'Rustenburg', postalCode: '0299', province: 'North West', hub: 'Bojanala', lat: -25.6894, lng: 27.2720, aliases: ['waterfall mall'] },
  { suburb: 'Potchefstroom', postalCode: '2520', province: 'North West', hub: 'Dr Kenneth Kaunda', lat: -26.7165, lng: 27.0972, aliases: ['potch', 'mooirivier'] },
  { suburb: 'Klerksdorp', postalCode: '2571', province: 'North West', hub: 'Dr Kenneth Kaunda', lat: -26.8521, lng: 26.6667 },
  { suburb: 'Mahikeng', postalCode: '2745', province: 'North West', hub: 'Ngaka Modiri Molema', lat: -25.8652, lng: 25.6442, aliases: ['mafikeng', 'mmabatho'] },
  { suburb: 'Brits', postalCode: '0250', province: 'North West', hub: 'Bojanala', lat: -25.6347, lng: 27.7802 },

  // Northern Cape
  { suburb: 'Kimberley', postalCode: '8301', province: 'Northern Cape', hub: 'Frances Baard', lat: -28.7495, lng: 24.7695, aliases: ['diamond pavilion'] },
  { suburb: 'Upington', postalCode: '8801', province: 'Northern Cape', hub: 'ZF Mgcawu', lat: -28.4478, lng: 21.2561 },
  { suburb: 'Kuruman', postalCode: '8460', province: 'Northern Cape', hub: 'John Taolo Gaetsewe', lat: -27.4524, lng: 23.4325 }
];

/**
 * Searches South African suburbs & regional towns by name, postal code, hub, province, or common alias
 */
export function searchSuburbs(query: string): SuburbEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return SA_SUBURBS;

  return SA_SUBURBS.filter((item) => {
    if (
      item.suburb.toLowerCase().includes(q) ||
      item.postalCode.includes(q) ||
      item.province.toLowerCase().includes(q) ||
      item.hub.toLowerCase().includes(q)
    ) {
      return true;
    }
    if (item.aliases?.some((alias) => alias.toLowerCase().includes(q))) {
      return true;
    }
    const provAliases = PROVINCE_ALIASES[item.province];
    if (provAliases?.some((alias) => alias === q || alias.startsWith(q))) {
      return true;
    }
    return false;
  });
}

/**
 * Calculates straight-line distance in kilometers using the Haversine formula
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Formats distance for clean South African retail UI (e.g. "850 m" or "1.2 km")
 */
export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1.0) {
    const meters = Math.round(distanceKm * 1000);
    return `${meters} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

/**
 * Determines whether a supermarket branch is currently open according to South African Standard Time (SAST, UTC+2).
 * Supports real OpenStreetMap opening_hours rules (e.g. "24/7", "Mo-Fr 08:00-19:00; Sa 08:00-17:00; Su 09:00-16:00").
 */
export function getBranchTradingStatus(
  hours: { open: string; close: string },
  rawHours?: string
): {
  isOpen: boolean;
  label: string;
} {
  try {
    const raw = (rawHours || '').trim();
    if (/^24\/7$/i.test(raw)) {
      return { isOpen: true, label: 'Open 24 hours' };
    }

    const now = new Date();
    const sastTimeStr = now.toLocaleTimeString('en-ZA', {
      timeZone: 'Africa/Johannesburg',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const sastDayStr = now.toLocaleDateString('en-US', {
      timeZone: 'Africa/Johannesburg',
      weekday: 'short'
    });
    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6
    };
    const todayIdx = dayMap[sastDayStr] ?? now.getDay();

    let effectiveOpen = hours.open;
    let effectiveClose = hours.close;

    if (raw) {
      const osmDayMap: Record<string, number> = {
        su: 0,
        mo: 1,
        tu: 2,
        we: 3,
        th: 4,
        fr: 5,
        sa: 6
      };
      const segments = raw.split(';').map((s) => s.trim()).filter(Boolean);
      for (const seg of segments) {
        const timeMatch = seg.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
        if (!timeMatch) continue;
        const pad = (t: string) => {
          const [h, m] = t.split(':');
          return `${h.padStart(2, '0')}:${m}`;
        };
        const dayPrefix = seg.slice(0, timeMatch.index).trim().toLowerCase();
        if (!dayPrefix || dayPrefix === 'mo-su') {
          effectiveOpen = pad(timeMatch[1]);
          effectiveClose = pad(timeMatch[2]);
          continue;
        }
        const ranges = dayPrefix.split(',').map((p) => p.trim());
        let matchesToday = false;
        for (const r of ranges) {
          const m = r.match(/^(mo|tu|we|th|fr|sa|su)(?:\s*[-–]\s*(mo|tu|we|th|fr|sa|su))?$/);
          if (!m) continue;
          const start = osmDayMap[m[1]];
          const end = m[2] ? osmDayMap[m[2]] : start;
          if (start <= end) {
            if (todayIdx >= start && todayIdx <= end) matchesToday = true;
          } else if (todayIdx >= start || todayIdx <= end) {
            matchesToday = true;
          }
        }
        if (matchesToday) {
          effectiveOpen = pad(timeMatch[1]);
          effectiveClose = pad(timeMatch[2]);
          break;
        }
      }
    }

    const [currentH, currentM] = sastTimeStr.split(':').map(Number);
    const currentMinutes = currentH * 60 + currentM;

    const [openH, openM] = effectiveOpen.split(':').map(Number);
    const openMinutes = openH * 60 + openM;

    const [closeH, closeM] = effectiveClose.split(':').map(Number);
    const closeMinutes = closeH * 60 + closeM;

    if (currentMinutes >= openMinutes && currentMinutes < closeMinutes) {
      return {
        isOpen: true,
        label: `Open · Closes ${effectiveClose}`
      };
    } else {
      return {
        isOpen: false,
        label: `Closed · Opens ${effectiveOpen}`
      };
    }
  } catch {
    return {
      isOpen: true,
      label: `Trading: ${hours.open} - ${hours.close}`
    };
  }
}

const LOCATION_EVENT_NAME = 'chuse_location_updated';
const BRANCHES_EVENT_NAME = 'chuse_branches_updated';
const LIVE_BRANCHES_CACHE_KEY = 'chuse_live_branches_v1';
const LIVE_BRANCHES_TTL_MS = 30 * 60 * 1000;

const liveBranchesMap = new Map<string, SupermarketBranch>();
const liveQueryCache = new Map<string, number>();

function hydrateLiveBranchesCache(): void {
  if (liveBranchesMap.size > 0 || typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(LIVE_BRANCHES_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt < Date.now()) {
      localStorage.removeItem(LIVE_BRANCHES_CACHE_KEY);
      return;
    }
    if (Array.isArray(parsed.branches)) {
      for (const b of parsed.branches) {
        if (b?.id && b?.coordinates && Number.isFinite(b.coordinates.lat) && Number.isFinite(b.coordinates.lng)) {
          liveBranchesMap.set(b.id, b);
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function persistLiveBranchesCache(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const branches = Array.from(liveBranchesMap.values()).slice(-250);
    localStorage.setItem(
      LIVE_BRANCHES_CACHE_KEY,
      JSON.stringify({
        expiresAt: Date.now() + LIVE_BRANCHES_TTL_MS,
        branches
      })
    );
  } catch {
    // Ignore quota errors
  }
}

function getApiEndpoints(pathAndQuery: string): string[] {
  const isNativeCapacitor =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:' ||
      (window.location.protocol === 'https:' && window.location.hostname === 'localhost'));
  return isNativeCapacitor
    ? [`https://chuse-chi.vercel.app${pathAndQuery}`]
    : [pathAndQuery, `https://chuse-chi.vercel.app${pathAndQuery}`];
}

function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)
  );
}

/**
 * Subscribes a component to live nearby-branch registry updates
 */
export function subscribeToBranchUpdates(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(BRANCHES_EVENT_NAME, listener);
  return () => {
    window.removeEventListener(BRANCHES_EVENT_NAME, listener);
  };
}

/**
 * Fetches real-world South African supermarket branches near exact GPS coordinates
 * from OpenStreetMap via /api/stores/nearby and merges them into the live branch registry.
 */
export async function fetchNearbyLiveBranches(
  coords: UserCoordinates,
  options?: {
    radiusKm?: number;
    storeId?: StoreId | 'all';
    force?: boolean;
  }
): Promise<SupermarketBranch[]> {
  if (!isValidCoordinate(coords.lat, coords.lng)) return [];
  hydrateLiveBranchesCache();

  const radiusKm = Math.min(100, Math.max(5, options?.radiusKm ?? 15));
  const storeId = options?.storeId || 'all';
  const radiusBucket = radiusKm <= 10 ? 10 : radiusKm <= 25 ? 25 : radiusKm <= 50 ? 50 : 100;
  const queryKey = `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}::${radiusBucket}::${storeId}`;

  const lastFetched = liveQueryCache.get(queryKey);
  if (!options?.force && lastFetched && Date.now() - lastFetched < LIVE_BRANCHES_TTL_MS) {
    return Array.from(liveBranchesMap.values());
  }

  const qs = `lat=${encodeURIComponent(coords.lat.toFixed(5))}&lng=${encodeURIComponent(
    coords.lng.toFixed(5)
  )}&radiusKm=${encodeURIComponent(String(radiusBucket))}&storeId=${encodeURIComponent(storeId)}`;

  for (const url of getApiEndpoints(`/api/stores/nearby?${qs}`)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
        continue;
      }
      const data = await res.json();
      if (data?.ok && Array.isArray(data.branches)) {
        let addedAny = false;
        for (const b of data.branches as SupermarketBranch[]) {
          if (b?.id && b?.coordinates && isValidCoordinate(b.coordinates.lat, b.coordinates.lng)) {
            liveBranchesMap.set(b.id, b);
            addedAny = true;
          }
        }
        liveQueryCache.set(queryKey, Date.now());
        if (addedAny) {
          persistLiveBranchesCache();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(BRANCHES_EVENT_NAME));
          }
        }
        return data.branches;
      }
      return [];
    } catch {
      // Try next endpoint
    }
  }
  return [];
}

/**
 * Forward-geocodes any South African suburb, township, street, or postal code
 * into exact GPS coordinates via /api/location/search.
 */
export async function geocodeSuburbQuery(query: string): Promise<SuburbEntry[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const qs = `q=${encodeURIComponent(trimmed)}&limit=5`;
  for (const url of getApiEndpoints(`/api/location/search?${qs}`)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
        continue;
      }
      const data = await res.json();
      if (data?.ok && Array.isArray(data.results)) {
        return data.results.filter(
          (r: any) => r && isValidCoordinate(Number(r.lat), Number(r.lng))
        );
      }
      return [];
    } catch {
      // Try fallback endpoint
    }
  }
  return [];
}

/**
 * Formats decimal coordinates properly with hemisphere (fixes double-negative "-26.10° S")
 */
export function formatCoordinates(lat: number, lng: number, precision = 5): string {
  const latHem = lat < 0 ? 'S' : 'N';
  const lngHem = lng < 0 ? 'W' : 'E';
  return `${Math.abs(lat).toFixed(precision)}° ${latHem}, ${Math.abs(lng).toFixed(precision)}° ${lngHem}`;
}

/**
 * Classifies GPS horizontal accuracy radius into natural, human-friendly status wording
 */
export function getAccuracyBadge(accuracyMeters?: number): LocationAccuracyInfo {
  if (typeof accuracyMeters !== 'number' || !Number.isFinite(accuracyMeters) || accuracyMeters <= 0) {
    return { tier: 'unknown', label: 'Saved area', metersText: '' };
  }
  const rounded = Math.round(accuracyMeters);
  const metersText =
    rounded < 1000 ? `within ${rounded} m` : `within ${(rounded / 1000).toFixed(1)} km`;

  if (rounded <= 40) {
    return { tier: 'high', label: 'Exact location', metersText };
  }
  if (rounded <= 180) {
    return { tier: 'medium', label: 'Nearby area', metersText };
  }
  return { tier: 'low', label: 'Using approximate area', metersText };
}

/**
 * Persists user coordinates to localStorage and notifies all active views immediately
 */
export function saveUserCoordinates(coords: UserCoordinates): void {
  if (!isValidCoordinate(coords.lat, coords.lng)) return;
  const stamped: UserCoordinates = {
    ...coords,
    timestamp: coords.timestamp ?? Date.now()
  };
  try {
    localStorage.setItem('chuse_user_coordinates', JSON.stringify(stamped));
  } catch (e) {
    console.warn('Could not cache coordinates', e);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<UserCoordinates>(LOCATION_EVENT_NAME, { detail: stamped }));
  }
}

/**
 * Subscribes a component to live GPS / suburb coordinate updates across the app
 */
export function subscribeToLocationUpdates(
  listener: (coords: UserCoordinates) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleCustom = (e: Event) => {
    const detail = (e as CustomEvent<UserCoordinates>).detail;
    if (detail && typeof detail.lat === 'number' && typeof detail.lng === 'number') {
      listener(detail);
    }
  };
  const handleStorage = (e: StorageEvent) => {
    if (e.key === 'chuse_user_coordinates') {
      listener(getSavedOrFallbackCoordinates());
    }
  };

  window.addEventListener(LOCATION_EVENT_NAME, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(LOCATION_EVENT_NAME, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

function formatGeolocationError(error: GeolocationPositionError): Error {
  let msg = 'Unable to retrieve location.';
  if (error.code === error.PERMISSION_DENIED) {
    msg = 'Location permission was denied. Please allow precise location access to see supermarkets near you.';
  } else if (error.code === error.POSITION_UNAVAILABLE) {
    msg = 'GPS signal is currently unavailable. Try stepping near a window or enabling Location Services.';
  } else if (error.code === error.TIMEOUT) {
    msg = 'GPS lock timed out. Please try again.';
  }
  return new Error(msg);
}

/**
 * Multi-sample High-Accuracy GPS acquisition using watchPosition().
 * Instead of accepting the first noisy cell-tower reading, it listens briefly
 * for satellite/GNSS refinement, keeps the tightest accuracy (lowest meters),
 * streams progress via `onProgress`, and exits early once locked <= desiredAccuracyMeters.
 */
export function requestUserLocation(options?: GPSRequestOptions): Promise<UserCoordinates> {
  const desiredAccuracy = options?.desiredAccuracyMeters ?? 25;
  const maxWaitMs = options?.maxWaitMs ?? 9000;
  const allowCoarseFallback = options?.allowCoarseFallback ?? true;

  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }

    let settled = false;
    let watchId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let bestCoords: UserCoordinates | null = null;
    let sampleCount = 0;

    const cleanup = () => {
      if (watchId !== null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {}
        watchId = null;
      }
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const finishSuccess = (finalCoords: UserCoordinates) => {
      if (settled) return;
      settled = true;
      cleanup();
      saveUserCoordinates(finalCoords);
      resolve(finalCoords);
    };

    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const tryCoarseFallback = (originalError: GeolocationPositionError) => {
      if (!allowCoarseFallback || originalError.code === originalError.PERMISSION_DENIED) {
        finishError(formatGeolocationError(originalError));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coarseCoords: UserCoordinates = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp || Date.now(),
            samples: 1,
            source: 'gps'
          };
          finishSuccess(coarseCoords);
        },
        (fallbackErr) => {
          finishError(formatGeolocationError(fallbackErr));
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 15000 }
      );
    };

    timerId = setTimeout(() => {
      if (bestCoords) {
        finishSuccess(bestCoords);
      } else {
        cleanup();
        if (allowCoarseFallback) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              finishSuccess({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy: pos.coords.accuracy,
                timestamp: pos.timestamp || Date.now(),
                samples: 1,
                source: 'gps'
              });
            },
            (err) => finishError(formatGeolocationError(err)),
            { enableHighAccuracy: false, timeout: 5000, maximumAge: 15000 }
          );
        } else {
          finishError(new Error('GPS lock timed out. Please try again.'));
        }
      }
    }, maxWaitMs);

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (settled) return;
        sampleCount += 1;

        const candidate: UserCoordinates = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp || Date.now(),
          samples: sampleCount,
          source: 'gps'
        };

        if (!isValidCoordinate(candidate.lat, candidate.lng)) return;

        const candAcc = typeof candidate.accuracy === 'number' ? candidate.accuracy : Infinity;
        const bestAcc =
          bestCoords && typeof bestCoords.accuracy === 'number'
            ? bestCoords.accuracy
            : Infinity;

        // Keep the most accurate sample (or accept newer reading if already within tight accuracy)
        if (!bestCoords || candAcc < bestAcc || (candAcc <= desiredAccuracy && candAcc <= bestAcc + 5)) {
          bestCoords = candidate;
          // Only broadcast live progress if reasonably accurate so we don't flash a 3km cell-tower jump
          if (candAcc <= 1500) {
            saveUserCoordinates(candidate);
            options?.onProgress?.(candidate);
          }
        }

        // Stop early as soon as we achieve a crisp satellite lock
        if (bestCoords && typeof bestCoords.accuracy === 'number') {
          if (bestCoords.accuracy <= 15 || (bestCoords.accuracy <= desiredAccuracy && sampleCount >= 2)) {
            finishSuccess(bestCoords);
          }
        }
      },
      (error) => {
        if (bestCoords) {
          finishSuccess(bestCoords);
        } else {
          cleanup();
          tryCoarseFallback(error);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: maxWaitMs,
        maximumAge: 0
      }
    );
  });
}

/**
 * Continuous live GPS watcher that ignores noisier accuracy spikes unless the user moved.
 * Returns a stop() cleanup function.
 */
export function watchUserLocation(
  onUpdate: (coords: UserCoordinates) => void,
  onError?: (err: Error) => void
): () => void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return () => {};
  }

  let bestCoords: UserCoordinates | null = null;
  let samples = 0;

  const watchId = navigator.geolocation.watchPosition(
    (position) => {
      samples += 1;
      const next: UserCoordinates = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp || Date.now(),
        samples,
        source: 'gps'
      };

      if (!bestCoords) {
        bestCoords = next;
        saveUserCoordinates(next);
        onUpdate(next);
        return;
      }

      const movedMeters =
        calculateDistanceKm(bestCoords.lat, bestCoords.lng, next.lat, next.lng) * 1000;
      const nextAcc = next.accuracy ?? Infinity;
      const prevAcc = bestCoords.accuracy ?? Infinity;

      // Accept if tighter accuracy OR user clearly moved beyond accuracy noise
      if (nextAcc < prevAcc || movedMeters > Math.max(30, nextAcc * 0.75)) {
        bestCoords = next;
        saveUserCoordinates(next);
        onUpdate(next);
      }
    },
    (error) => {
      onError?.(formatGeolocationError(error));
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    }
  );

  return () => {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {}
  };
}

/**
 * Reverse-geocodes exact GPS coordinates to real South African street/suburb/postal code
 * via the Chuse backend (/api/location/reverse) with graceful offline fallback.
 */
export async function reverseGeocodeCoordinates(
  coords: UserCoordinates
): Promise<ReverseGeocodeResult | null> {
  const qs = `lat=${encodeURIComponent(coords.lat.toFixed(6))}&lng=${encodeURIComponent(
    coords.lng.toFixed(6)
  )}`;
  const isNativeCapacitor =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:' ||
      (window.location.protocol === 'https:' && window.location.hostname === 'localhost'));

  const endpoints = isNativeCapacitor
    ? [`https://chuse-chi.vercel.app/api/location/reverse?${qs}`]
    : [
        `/api/location/reverse?${qs}`,
        `https://chuse-chi.vercel.app/api/location/reverse?${qs}`
      ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
        continue;
      }
      const data: ReverseGeocodeResult = await res.json();
      if (data?.ok && (data.suburb || data.city)) {
        return data;
      }
      return null;
    } catch {
      // Try fallback endpoint
    }
  }
  return null;
}

/**
 * Resolves GPS coordinates using live reverse geocoding (exact street/suburb/postal code)
 * paired with the closest supermarket branch, seamlessly falling back offline to local SA_SUBURBS.
 */
export async function resolveLocationWithReverseGeocode(
  coords: UserCoordinates,
  maxMetroRadiusKm = 35
): Promise<ResolvedLocation | null> {
  const localResolved = resolveLocationFromCoordinates(coords, maxMetroRadiusKm);
  const reverse = await reverseGeocodeCoordinates(coords);

  if (reverse && reverse.ok) {
    const resolvedSuburb = reverse.suburb || localResolved?.suburb || 'South Africa';
    const resolvedProvince =
      reverse.province || localResolved?.province || 'Gauteng';
    const resolvedHub = reverse.city || localResolved?.hub || resolvedProvince;
    const resolvedPostal = reverse.postalCode || localResolved?.postalCode || '';

    // Enrich cached coordinates with the verified reverse-geocoded address
    saveUserCoordinates({
      ...coords,
      suburbName: resolvedSuburb,
      streetAddress: reverse.displayAddress || reverse.street || undefined,
      city: resolvedHub,
      province: resolvedProvince,
      postalCode: resolvedPostal
    });

    return {
      suburb: resolvedSuburb,
      streetAddress: reverse.displayAddress || reverse.street || undefined,
      postalCode: resolvedPostal,
      province: resolvedProvince,
      hub: resolvedHub,
      branch: localResolved?.branch || null,
      distanceFormatted: localResolved?.distanceFormatted,
      isRegionalFallback: localResolved?.isRegionalFallback ?? false,
      reverseGeocoded: true
    };
  }

  return localResolved;
}

/**
 * Gets cached user location from local storage or returns Sandton City as default
 */
export function getSavedOrFallbackCoordinates(): UserCoordinates {
  try {
    const cached = localStorage.getItem('chuse_user_coordinates');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
        return { ...parsed, source: parsed.source || 'saved' };
      }
    }
  } catch {}

  // Fallback default: Sandton City, Johannesburg
  return {
    lat: -26.1076,
    lng: 28.0526,
    suburbName: 'Sandton City',
    source: 'default'
  };
}

/**
 * Finds supermarket branches sorted by distance to the user.
 * When no branch falls within maxDistanceKm and fallbackToNearest is not false,
 * gracefully returns the closest regional branches nationwide instead of an empty list.
 */
export function findNearestBranches(
  coords: UserCoordinates,
  options?: {
    storeId?: StoreId | 'all';
    maxDistanceKm?: number;
    limit?: number;
    /** Defaults to true so regional/rural users outside big metros still receive nearest branches */
    fallbackToNearest?: boolean;
  }
): BranchWithDistance[] {
  hydrateLiveBranchesCache();
  const storeFilter = options?.storeId || 'all';
  const maxDistance = options?.maxDistanceKm ?? 50; // default 50km radius
  const limit = options?.limit || 20;
  const fallbackToNearest = options?.fallbackToNearest ?? true;

  // Merge live real-world OSM branches with curated static branches, deduplicating same-chain
  // entries within 250m (preferring live OSM coordinates & real opening hours while preserving
  // extra store features from curated entries).
  const liveList = Array.from(liveBranchesMap.values());
  const mergedBranches: SupermarketBranch[] = [...liveList];

  for (const staticBranch of SUPERMARKET_BRANCHES) {
    const existingIdx = mergedBranches.findIndex(
      (b) =>
        b.storeId === staticBranch.storeId &&
        calculateDistanceKm(
          b.coordinates.lat,
          b.coordinates.lng,
          staticBranch.coordinates.lat,
          staticBranch.coordinates.lng
        ) < 0.25
    );
    if (existingIdx >= 0) {
      const live = mergedBranches[existingIdx];
      mergedBranches[existingIdx] = {
        ...staticBranch,
        ...live,
        phone: live.phone || staticBranch.phone,
        hasBakery: live.hasBakery ?? staticBranch.hasBakery,
        hasDeli: live.hasDeli ?? staticBranch.hasDeli,
        hasLiquorShop: live.hasLiquorShop ?? staticBranch.hasLiquorShop,
        hasDriveThrough: live.hasDriveThrough ?? staticBranch.hasDriveThrough,
      };
    } else {
      mergedBranches.push(staticBranch);
    }
  }

  const sortedBranches: BranchWithDistance[] = mergedBranches
    .filter((b) => storeFilter === 'all' || b.storeId === storeFilter)
    .map((b) => {
      const dist = calculateDistanceKm(coords.lat, coords.lng, b.coordinates.lat, b.coordinates.lng);
      const status = getBranchTradingStatus(b.tradingHours, b.openingHoursRaw);

      return {
        ...b,
        distanceKm: dist,
        distanceFormatted: formatDistance(dist),
        isOpenNow: status.isOpen,
        openStatusLabel: status.label,
        isOutsideRadius: false
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const withinRadius = sortedBranches.filter((b) => b.distanceKm <= maxDistance);
  if (withinRadius.length > 0 || !fallbackToNearest) {
    return withinRadius.slice(0, limit);
  }

  // Regional fallback: return closest branches nationwide flagged as outside metro radius
  return sortedBranches.slice(0, limit).map((b) => ({
    ...b,
    isOutsideRadius: true
  }));
}

/**
 * Finds the closest South African town or suburb from SA_SUBURBS for any coordinates
 */
export function findNearestSuburb(coords: UserCoordinates): SuburbWithDistance | null {
  if (SA_SUBURBS.length === 0) return null;

  let closest: SuburbWithDistance | null = null;
  for (const item of SA_SUBURBS) {
    const dist = calculateDistanceKm(coords.lat, coords.lng, item.lat, item.lng);
    if (!closest || dist < closest.distanceKm) {
      closest = {
        ...item,
        distanceKm: dist,
        distanceFormatted: formatDistance(dist)
      };
    }
  }
  return closest;
}

/**
 * Resolves GPS coordinates into a suburb/town + nearest supermarket branch.
 * Works reliably both inside major metros (within maxMetroRadiusKm) and in
 * regional/rural South African towns outside the metro radius.
 */
export function resolveLocationFromCoordinates(
  coords: UserCoordinates,
  maxMetroRadiusKm = 35
): ResolvedLocation | null {
  const nearestBranches = findNearestBranches(coords, {
    maxDistanceKm: maxMetroRadiusKm,
    limit: 1,
    fallbackToNearest: true
  });
  const closestBranch = nearestBranches[0] || null;
  const closestSuburb = findNearestSuburb(coords);

  if (closestBranch && !closestBranch.isOutsideRadius) {
    return {
      suburb: closestBranch.suburb,
      postalCode: closestBranch.postalCode,
      province: closestBranch.province,
      hub: closestBranch.city,
      branch: closestBranch,
      distanceFormatted: closestBranch.distanceFormatted,
      isRegionalFallback: false
    };
  }

  // Outside metro radius: prefer the nearest SA regional town if it is closer than the nearest branch
  if (closestSuburb && (!closestBranch || closestSuburb.distanceKm <= closestBranch.distanceKm)) {
    return {
      suburb: closestSuburb.suburb,
      postalCode: closestSuburb.postalCode,
      province: closestSuburb.province,
      hub: closestSuburb.hub,
      branch: closestBranch,
      distanceFormatted: closestBranch?.distanceFormatted ?? closestSuburb.distanceFormatted,
      isRegionalFallback: true
    };
  }

  if (closestBranch) {
    return {
      suburb: closestBranch.suburb,
      postalCode: closestBranch.postalCode,
      province: closestBranch.province,
      hub: closestBranch.city,
      branch: closestBranch,
      distanceFormatted: closestBranch.distanceFormatted,
      isRegionalFallback: true
    };
  }

  return null;
}

/**
 * Returns the single nearest branch for a specific supermarket chain
 */
export function getNearestBranchForStore(
  coords: UserCoordinates,
  storeId: StoreId
): BranchWithDistance | null {
  const matches = findNearestBranches(coords, {
    storeId,
    maxDistanceKm: 100,
    limit: 1,
    fallbackToNearest: true
  });
  return matches[0] || null;
}

/**
 * Generates an accurate turn-by-turn Google Maps driving directions URL
 * (anchored to the user's exact GPS coordinates when available).
 */
export function getGoogleMapsDirectionsUrl(
  branch: SupermarketBranch,
  originCoords?: UserCoordinates | null
): string {
  const dest = `${branch.coordinates.lat},${branch.coordinates.lng}`;
  // Only anchor origin when we have a tight GPS lock (<= 250m); otherwise let Google Maps use live device GPS
  const hasTightOrigin =
    originCoords &&
    originCoords.source === 'gps' &&
    isValidCoordinate(originCoords.lat, originCoords.lng) &&
    (typeof originCoords.accuracy !== 'number' || originCoords.accuracy <= 250);
  const originParam = hasTightOrigin
    ? `&origin=${originCoords.lat},${originCoords.lng}`
    : '';
  return `https://www.google.com/maps/dir/?api=1${originParam}&destination=${dest}&travelmode=driving`;
}
