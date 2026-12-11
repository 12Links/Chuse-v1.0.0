import type { StoreId } from '../types';

export interface DurbanRetailHub {
  id: string;
  name: string;
  suburb: string;
  area:
    | 'Westville / Highway'
    | 'Umhlanga / North'
    | 'Berea / Central'
    | 'Springfield / Umgeni'
    | 'Amanzimtoti / South';
  coordinates: { lat: number; lng: number };
  storeIds: StoreId[];
  avgLoopMinutes: number;
  runnerBaseFeeZar: number;
  notes: string;
}

export const DURBAN_RETAIL_HUBS: DurbanRetailHub[] = [
  {
    id: 'hub-pavilion',
    name: 'The Pavilion Shopping Centre',
    suburb: 'Westville',
    area: 'Westville / Highway',
    coordinates: { lat: -29.8505, lng: 30.9355 },
    storeIds: ['checkers', 'pnp', 'woolworths', 'foodlovers'],
    avgLoopMinutes: 18,
    runnerBaseFeeZar: 49,
    notes:
      'Checkers Hyper, Pick n Pay, Woolworths Food & Food Lover’s Market under one roof; Boxer Westville HQ 4 min away.'
  },
  {
    id: 'hub-gateway',
    name: 'Gateway Theatre of Shopping',
    suburb: 'Umhlanga Ridge',
    area: 'Umhlanga / North',
    coordinates: { lat: -29.7267, lng: 31.0663 },
    storeIds: ['checkers', 'woolworths', 'foodlovers', 'spar'],
    avgLoopMinutes: 20,
    runnerBaseFeeZar: 49,
    notes:
      'High-density North Durban anchor with Checkers Hyper, Woolworths Food, Food Lover’s Market & adjacent SPAR.'
  },
  {
    id: 'hub-musgrave',
    name: 'Musgrave Centre & Berea Node',
    suburb: 'Musgrave / Berea',
    area: 'Berea / Central',
    coordinates: { lat: -29.8472, lng: 31.0028 },
    storeIds: ['pnp', 'woolworths', 'checkers', 'spar'],
    avgLoopMinutes: 15,
    runnerBaseFeeZar: 45,
    notes: 'Compact urban hub serving Berea, Morningside, Glenwood & Essenwood households.'
  },
  {
    id: 'hub-springfield',
    name: 'Springfield Retail Centre & Value Centre',
    suburb: 'Springfield Park',
    area: 'Springfield / Umgeni',
    coordinates: { lat: -29.8114, lng: 30.9967 },
    storeIds: ['checkers', 'pnp', 'foodlovers', 'boxer', 'shoprite'],
    avgLoopMinutes: 22,
    runnerBaseFeeZar: 49,
    notes:
      'Best bulk & discount split-basket node combining Boxer, Shoprite, Checkers Hyper & Food Lover’s Market.'
  },
  {
    id: 'hub-galleria',
    name: 'Galleria Mall & Arbour Crossing',
    suburb: 'Amanzimtoti',
    area: 'Amanzimtoti / South',
    coordinates: { lat: -30.0315, lng: 30.8962 },
    storeIds: ['checkers', 'pnp', 'woolworths', 'foodlovers', 'boxer'],
    avgLoopMinutes: 22,
    runnerBaseFeeZar: 55,
    notes: 'South Coast anchor cluster covering Amanzimtoti, Kingsburgh & Illovo.'
  }
];

export function getBestDurbanHubForStores(storeIds: StoreId[]): DurbanRetailHub {
  const unique = Array.from(new Set(storeIds));
  let best = DURBAN_RETAIL_HUBS[0];
  let bestScore = -1;
  for (const hub of DURBAN_RETAIL_HUBS) {
    const covered = unique.filter((id) => hub.storeIds.includes(id)).length;
    if (covered > bestScore) {
      bestScore = covered;
      best = hub;
    }
  }
  return best;
}
