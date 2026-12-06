import type { Product } from '../types';

/**
 * Lightweight (~3 KB) offline/empty-state South African staple catalog.
 * The full 7-retailer catalog is served dynamically from /api/products (Supabase/BFF)
 * so the 720 KB initialProducts.json is never shipped in the initial client bundle.
 */
export const FALLBACK_PRODUCTS: Product[] = [
  {
    id: 'sku-milk-2l',
    name: 'Clover Full Cream Fresh Milk 2L',
    category: 'Milk, Dairy & Eggs',
    unit: '2L',
    isPopular: true,
    barcode: '6001299011113',
    imageUrl:
      'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80',
    prices: [
      { storeId: 'checkers', price: 34.99, onSpecial: true, specialDetail: 'Xtra Savings', inStock: true },
      { storeId: 'pnp', price: 36.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'woolworths', price: 39.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'shoprite', price: 33.99, onSpecial: true, specialDetail: 'Lower Price', inStock: true },
      { storeId: 'spar', price: 37.5, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'foodlovers', price: 35.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'boxer', price: 32.99, onSpecial: true, specialDetail: 'Combo Deal', inStock: true },
    ],
  },
  {
    id: 'sku-bread-white',
    name: 'Albany Superior White Bread 700g',
    category: 'Bakery & Bread',
    unit: '700g',
    isPopular: true,
    barcode: '6001248000144',
    imageUrl:
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&auto=format&fit=crop&q=80',
    prices: [
      { storeId: 'checkers', price: 18.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'pnp', price: 18.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'woolworths', price: 21.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'shoprite', price: 17.99, onSpecial: true, specialDetail: 'Everyday Low Price', inStock: true },
      { storeId: 'spar', price: 19.5, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'foodlovers', price: 18.49, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'boxer', price: 16.99, onSpecial: true, specialDetail: 'Best Price', inStock: true },
    ],
  },
  {
    id: 'sku-eggs-18',
    name: 'Large Eggs 18pk',
    category: 'Milk, Dairy & Eggs',
    unit: '18pk',
    isPopular: true,
    barcode: '6001007012345',
    imageUrl:
      'https://images.unsplash.com/photo-1516448620398-c5f44bf9f441?w=400&auto=format&fit=crop&q=80',
    prices: [
      { storeId: 'checkers', price: 54.99, onSpecial: true, specialDetail: 'Buy 2 Save R10', inStock: true },
      { storeId: 'pnp', price: 56.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'woolworths', price: 62.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'shoprite', price: 52.99, onSpecial: true, specialDetail: 'Bulk Saver', inStock: true },
      { storeId: 'spar', price: 58.0, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'foodlovers', price: 55.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'boxer', price: 51.99, onSpecial: true, specialDetail: 'Everyday Saver', inStock: true },
    ],
  },
  {
    id: 'sku-sunfoil-2l',
    name: 'Sunfoil Pure Sunflower Oil 2L',
    category: 'Pantry Staples',
    unit: '2L',
    isPopular: true,
    barcode: '6001501010105',
    imageUrl:
      'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&auto=format&fit=crop&q=80',
    prices: [
      { storeId: 'checkers', price: 79.99, onSpecial: true, specialDetail: 'Xtra Savings', inStock: true },
      { storeId: 'pnp', price: 82.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'woolworths', price: 89.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'shoprite', price: 76.99, onSpecial: true, specialDetail: 'Low Price', inStock: true },
      { storeId: 'spar', price: 81.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'foodlovers', price: 78.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'boxer', price: 74.99, onSpecial: true, specialDetail: 'Combo Deal', inStock: true },
    ],
  },
  {
    id: 'sku-tastic-2kg',
    name: 'Tastic Long Grain Parboiled Rice 2kg',
    category: 'Pantry Staples',
    unit: '2kg',
    isPopular: true,
    barcode: '6001231000229',
    imageUrl:
      'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&auto=format&fit=crop&q=80',
    prices: [
      { storeId: 'checkers', price: 59.99, onSpecial: true, specialDetail: 'Xtra Savings', inStock: true },
      { storeId: 'pnp', price: 62.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'woolworths', price: 66.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'shoprite', price: 57.99, onSpecial: true, specialDetail: 'Everyday Low', inStock: true },
      { storeId: 'spar', price: 61.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'foodlovers', price: 60.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'boxer', price: 56.99, onSpecial: true, specialDetail: 'Best Price', inStock: true },
    ],
  },
  {
    id: 'sku-jacobs-200g',
    name: 'Jacobs Kronung Instant Coffee 200g',
    category: 'Coffee, Tea & Drinks',
    unit: '200g',
    isPopular: true,
    barcode: '8711000517994',
    imageUrl:
      'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=400&auto=format&fit=crop&q=80',
    prices: [
      { storeId: 'checkers', price: 149.99, onSpecial: true, specialDetail: 'Xtra Savings', inStock: true },
      { storeId: 'pnp', price: 159.99, onSpecial: true, specialDetail: 'Smart Shopper', inStock: true },
      { storeId: 'woolworths', price: 174.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'shoprite', price: 154.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'spar', price: 164.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'foodlovers', price: 158.99, onSpecial: false, specialDetail: '', inStock: true },
      { storeId: 'boxer', price: 152.99, onSpecial: false, specialDetail: '', inStock: true },
    ],
  },
];
