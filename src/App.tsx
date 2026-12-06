import React, { useState, useEffect, useMemo } from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Link,
  useLocation,
  useNavigate,
  useSearchParams
} from 'react-router-dom';
import { Product, BasketItem, UserProfile, StoreId, ChuseReceipt } from './types';
import InteractiveSpecialDeals from './components/InteractiveSpecialDeals';
import ProductCatalog from './components/ProductCatalog';
import StatsDashboard from './components/StatsDashboard';
import BarcodeScanner from './components/BarcodeScanner';
import { AuthenticationPage } from './components/AuthenticationPage';
import SettingsPage from './components/SettingsPage';
import { SafeAvatar } from './components/ui/SafeAvatar';
import ShoppingListsManager from './components/ShoppingListsManager';
import PriceDiscrepancyReporter from './components/PriceDiscrepancyReporter';
import AISavingsWizard from './components/AISavingsWizard';
import CartDrawer from './components/CartDrawer';
import HeroPromos from './components/HeroPromos';
import { ReceiptModal } from './components/ReceiptModal';
import { getCurrentReceipt } from './lib/receiptStorage';
import { supabase } from './lib/supabase';
import { getCurrentUserProfile, loginUser, syncBasket } from './lib/api';
import { FulfillmentModal, FulfillmentSettings } from './components/FulfillmentModal';
import { NearbyStoresModal } from './components/NearbyStoresModal';
import {
  getSavedOrFallbackCoordinates,
  requestUserLocation,
  resolveLocationFromCoordinates,
  resolveLocationWithReverseGeocode,
  saveUserCoordinates
} from './lib/locationService';
import { SearchOmnibar } from './components/SearchOmnibar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Toaster } from './components/ui/sonner';
import { toast } from 'sonner';
import {
  fetchLatestBasket,
  pushBasketUpdate,
  subscribeToBasketUpdates,
  setupAutoSyncOnResume
} from './lib/syncService';
import {
  initNotificationService,
  checkAndNotifyPriceDrops
} from './lib/notificationService';
import initialProductsData from './data/initialProducts.json';
import {
  ShoppingBag,
  MapPin,
  ChevronDown,
  X,
  Truck,
  Store,
  MessageSquareText,
  Settings
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type ActiveTab = 'catalog' | 'specials' | 'lists' | 'stats' | 'settings';

const TAB_TO_PATH: Record<ActiveTab, string> = {
  catalog: '/',
  specials: '/specials',
  lists: '/lists',
  stats: '/index',
  settings: '/settings'
};

function pathToTab(pathname: string): ActiveTab {
  if (pathname.startsWith('/specials')) return 'specials';
  if (pathname.startsWith('/lists')) return 'lists';
  if (pathname.startsWith('/index')) return 'stats';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'catalog';
}

const VALID_STORES = new Set<string>([
  'all',
  'checkers',
  'woolworths',
  'pnp',
  'shoprite',
  'foodlovers',
  'boxer',
  'spar'
]);

interface MainPageProps {
  user: UserProfile | null | undefined;
  setUser: (user: UserProfile | null) => void;
}

function MainPage({ user, setUser }: MainPageProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab: ActiveTab = pathToTab(location.pathname);

  const navigateToTab = (tab: ActiveTab) => {
    const targetPath = TAB_TO_PATH[tab];
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  // URL-synced query parameters (?q=, ?store=, ?aisle=, ?product=)
  const globalSearchTerm = searchParams.get('q') || '';
  const rawStore = searchParams.get('store') || 'all';
  const selectedStoreFilter: StoreId | 'all' = VALID_STORES.has(rawStore)
    ? (rawStore as StoreId | 'all')
    : 'all';
  const selectedCategoryFilter = searchParams.get('aisle') || 'All';
  const deepLinkedProductId = searchParams.get('product');

  const updateCatalogParams = (
    updates: Record<string, string | null>,
    ensureCatalogRoute = false
  ) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (!value || value === 'all' || value === 'All') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    });
    const qs = next.toString();
    if (ensureCatalogRoute && activeTab !== 'catalog') {
      navigate(qs ? `/?${qs}` : '/');
    } else {
      setSearchParams(next, { replace: true });
    }
  };

  const setGlobalSearchTerm = (val: string, ensureCatalog = false) =>
    updateCatalogParams({ q: val }, ensureCatalog);
  const setSelectedStoreFilter = (st: StoreId | 'all', ensureCatalog = false) =>
    updateCatalogParams({ store: st }, ensureCatalog);
  const setSelectedCategoryFilter = (cat: string) => updateCatalogParams({ aisle: cat });
  const setInspectProductParam = (prodId: string | null) =>
    updateCatalogParams({ product: prodId });

  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const savedProducts = localStorage.getItem('sa_price_compare_products');
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
    return (initialProductsData as Product[]) || [];
  });
  const [basket, setBasket] = useState<BasketItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // Drawers & Modals
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAiWizardOpen, setIsAiWizardOpen] = useState(false);
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<ChuseReceipt | null>(() => getCurrentReceipt());
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // Suburb & Fulfillment selector
  const [fulfillmentSettings, setFulfillmentSettings] = useState<FulfillmentSettings>(() => {
    try {
      const stored = localStorage.getItem('sa_fulfillment_settings');
      if (stored) return JSON.parse(stored);
    } catch {}
    return {
      suburb: 'Sandton City',
      postalCode: '2196',
      province: user?.preferredStoreLocation || localStorage.getItem('sa_preferred_province') || 'Gauteng',
      hub: 'Johannesburg',
      mode: 'deliveryApp'
    };
  });
  const [isFulfillmentModalOpen, setIsFulfillmentModalOpen] = useState(false);
  const [isNearbyStoresModalOpen, setIsNearbyStoresModalOpen] = useState(false);

  const [isSearchingRealTime, setIsSearchingRealTime] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Escape-to-close for Report Modal and AI Wizard Sheet
  useEffect(() => {
    if (!isReportModalOpen && !isAiWizardOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isReportModalOpen) setIsReportModalOpen(false);
        if (isAiWizardOpen) setIsAiWizardOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isReportModalOpen, isAiWizardOpen]);

  const searchRealStorePricing = async (query: string) => {
    if (!query.trim()) return;
    setIsSearchingRealTime(true);
    setSearchError(null);
    try {
      let res = await fetch('/api/products/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query })
      });
      if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
        res = await fetch('https://chuse-chi.vercel.app/api/products/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query })
        });
      }
      if (!res.ok) {
        throw new Error('Server failed to query live South African retail indexes.');
      }
      const newProducts: Product[] = await res.json();
      if (newProducts && newProducts.length > 0) {
        const newIds = new Set(newProducts.map(p => p.id));
        const filteredExisting = products.filter(p => !newIds.has(p.id));
        saveProducts([...newProducts, ...filteredExisting]);
      } else {
        setSearchError('No products indexed for this term. Try staples like coffee, milk, or bread.');
      }
    } catch (err: any) {
      const q = query.trim().toLowerCase();
      const localMatches = (initialProductsData as Product[]).filter(
        p => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
      );
      if (localMatches.length > 0) {
        const newIds = new Set(localMatches.map(p => p.id));
        const filteredExisting = products.filter(p => !newIds.has(p.id));
        saveProducts([...localMatches, ...filteredExisting]);
      } else {
        setSearchError(err.message || 'Could not connect to live retail database indices.');
      }
    } finally {
      setIsSearchingRealTime(false);
    }
  };

  useEffect(() => {
    try {
      const savedProducts = localStorage.getItem('sa_price_compare_products');
      if (savedProducts) {
        const parsed = JSON.parse(savedProducts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProducts(parsed);
        }
      }
    } catch {
      setProducts((initialProductsData as Product[]) || []);
    }

    const fetchLiveProducts = async () => {
      try {
        let res = await fetch('/api/products');
        if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
          res = await fetch('https://chuse-chi.vercel.app/api/products');
        }
        if (res.ok) {
          const serverProds: Product[] = await res.json();
          if (Array.isArray(serverProds) && serverProds.length > 0) {
            setProducts(serverProds);
            localStorage.setItem('sa_price_compare_products', JSON.stringify(serverProds));
          }
        }
      } catch {
        // Silent background sync fallback
      }
    };
    fetchLiveProducts();

    // High-accuracy GPS startup lock with multi-sample refinement + live reverse geocoding
    let isLocationEffectActive = true;
    const applyResolvedLocation = (resolved: ReturnType<typeof resolveLocationFromCoordinates>) => {
      if (!resolved || !isLocationEffectActive) return;
      setFulfillmentSettings(prev => {
        if (
          prev.suburb === resolved.suburb &&
          prev.postalCode === resolved.postalCode &&
          prev.activeStoreBranchId === resolved.branch?.id &&
          prev.distanceFormatted === resolved.distanceFormatted
        ) {
          return prev;
        }
        const updated: FulfillmentSettings = {
          ...prev,
          suburb: resolved.suburb,
          postalCode: resolved.postalCode,
          province: resolved.province,
          hub: resolved.hub,
          activeStoreBranchId: resolved.branch?.id,
          activeStoreBranchName: resolved.branch?.name,
          distanceFormatted: resolved.distanceFormatted
        };
        try {
          localStorage.setItem('sa_fulfillment_settings', JSON.stringify(updated));
        } catch {}
        return updated;
      });
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      requestUserLocation({
        desiredAccuracyMeters: 30,
        maxWaitMs: 8500,
        allowCoarseFallback: true,
        onProgress: (coords) => {
          applyResolvedLocation(resolveLocationFromCoordinates(coords, 35));
        }
      })
        .then(async (bestCoords) => {
          if (!isLocationEffectActive) return;
          const resolved = await resolveLocationWithReverseGeocode(bestCoords, 35);
          applyResolvedLocation(resolved);
        })
        .catch(() => {
          // Permission denied or GPS unavailable — keep saved or default location
        });
    }

    initNotificationService();

    fetchLatestBasket().then((latest) => {
      if (latest && latest.length > 0) {
        setBasket(latest);
      }
    });

    const cleanupResume = setupAutoSyncOnResume(() => {
      fetchLatestBasket().then((refreshed) => {
        if (refreshed) {
          setBasket(refreshed);
        }
      });
    });

    return () => {
      isLocationEffectActive = false;
      cleanupResume();
    };
  }, []);

  // Realtime multi-device cloud cart subscription
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.id) {
        unsubscribe = subscribeToBasketUpdates(session.user.id, (cloudBasket) => {
          setBasket(cloudBasket);
        });
      }
    });
    return () => {
      unsubscribe?.();
    };
  }, [user]);

  useEffect(() => {
    if (products && products.length > 0) {
      checkAndNotifyPriceDrops(products);
    }
  }, [products]);

  const saveProducts = (updatedProducts: Product[]) => {
    setProducts(updatedProducts);
    localStorage.setItem('sa_price_compare_products', JSON.stringify(updatedProducts));
  };

  const saveBasket = async (updatedBasket: BasketItem[]) => {
    setBasket(updatedBasket);
    await pushBasketUpdate(updatedBasket);

    try {
      await syncBasket(updatedBasket);
    } catch {
      // Local and Supabase already updated
    }
  };

  const addToBasket = (productId: string) => {
    const prod = products.find(p => p.id === productId);
    const existing = basket.find(item => item.productId === productId);
    const updated = existing
      ? basket.map(item =>
          item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item
        )
      : [...basket, { productId, quantity: 1 }];
    saveBasket(updated);
    if (prod) {
      setLiveAnnouncement(`Added ${prod.name} to basket`);
    }
  };

  const addMultipleToBasket = (productIds: string[]) => {
    let updated = [...basket];
    productIds.forEach(pid => {
      const existing = updated.find(i => i.productId === pid);
      if (existing) {
        updated = updated.map(i => (i.productId === pid ? { ...i, quantity: i.quantity + 1 } : i));
      } else {
        updated.push({ productId: pid, quantity: 1 });
      }
    });
    saveBasket(updated);
    setLiveAnnouncement(`Added ${productIds.length} items to basket`);
  };

  const updateQuantity = (productId: string, delta: number) => {
    const updated = basket
      .map(item => {
        if (item.productId === productId) {
          const newQty = item.quantity + delta;
          return { ...item, quantity: newQty };
        }
        return item;
      })
      .filter(item => item.quantity > 0);
    saveBasket(updated);
  };

  const removeFromBasket = (productId: string) => {
    const prod = products.find(p => p.id === productId);
    const updated = basket.filter(item => item.productId !== productId);
    saveBasket(updated);
    if (prod) {
      setLiveAnnouncement(`Removed ${prod.name} from basket`);
    }
  };

  const clearBasket = () => {
    saveBasket([]);
    setLiveAnnouncement('Cleared basket');
    toast.info('Basket cleared');
  };

  const handleSwapItem = (oldProductId: string, newProductId: string) => {
    const targetItem = basket.find(b => b.productId === oldProductId);
    const qty = targetItem ? targetItem.quantity : 1;
    const withoutOld = basket.filter(b => b.productId !== oldProductId);
    const existingNew = withoutOld.find(b => b.productId === newProductId);

    const updated = existingNew
      ? withoutOld.map(b =>
          b.productId === newProductId ? { ...b, quantity: b.quantity + qty } : b
        )
      : [...withoutOld, { productId: newProductId, quantity: qty }];
    saveBasket(updated);
    setLiveAnnouncement('Swapped staple item in basket');
  };

  const handleAddLiveProducts = (newProducts: Product[]) => {
    if (newProducts && newProducts.length > 0) {
      const newIds = new Set(newProducts.map(p => p.id));
      const filteredExisting = products.filter(p => !newIds.has(p.id));
      saveProducts([...newProducts, ...filteredExisting]);
    }
  };

  // Live basket metrics
  const basketItemCount = useMemo(
    () => basket.reduce((acc, item) => acc + item.quantity, 0),
    [basket]
  );

  const basketLowestTotal = useMemo(() => {
    if (basket.length === 0) return 0;
    let sum = 0;
    basket.forEach(item => {
      const prod = products.find(p => p.id === item.productId);
      if (!prod) return;
      const validPrices = prod.prices.filter(p => p.inStock && p.price > 0);
      if (validPrices.length > 0) {
        sum += Math.min(...validPrices.map(p => p.price)) * item.quantity;
      }
    });
    return sum;
  }, [basket, products]);

  const basketTotalSavings = useMemo(() => {
    if (basket.length === 0) return 0;
    let savings = 0;
    basket.forEach(item => {
      const prod = products.find(p => p.id === item.productId);
      if (!prod) return;
      const validPrices = prod.prices.filter(p => p.inStock && p.price > 0).map(p => p.price);
      if (validPrices.length > 1) {
        savings += (Math.max(...validPrices) - Math.min(...validPrices)) * item.quantity;
      }
    });
    return savings;
  }, [basket, products]);

  const handleSaveFulfillment = (newSettings: FulfillmentSettings) => {
    setFulfillmentSettings(newSettings);
    localStorage.setItem('sa_fulfillment_settings', JSON.stringify(newSettings));
    localStorage.setItem('sa_preferred_province', newSettings.province);
    if (user) {
      const updatedUser = { ...user, preferredStoreLocation: newSettings.province };
      setUser(updatedUser);
      localStorage.setItem('sa_user_profile', JSON.stringify(updatedUser));
    }
    toast.success(`Location set to ${newSettings.suburb} (${newSettings.mode === 'deliveryApp' ? 'Delivery' : 'In-Store'})`);
  };

  return (
    <div
      id="chuse-container"
      className="min-h-dvh bg-[#F8FAFC] text-slate-900 font-sans selection:bg-[#FFE600] selection:text-slate-950 w-full max-w-full overflow-x-clip"
    >
      {/* Screen-reader live region for basket announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Sticky Utility Header */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 w-full pt-safe px-safe">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-1.5 sm:py-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
            {/* Brand + Location Trigger + Mobile Right Actions */}
            <div className="flex items-center justify-between w-full sm:w-auto gap-2 shrink-0">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <Link
                  to="/"
                  onClick={() => {
                    setSelectedStoreFilter('all');
                    setSelectedCategoryFilter('All');
                  }}
                  className="flex items-center min-h-[40px] pr-1 cursor-pointer shrink-0"
                >
                  <span className="text-2xl font-black font-display lowercase tracking-tight text-slate-950 leading-none">
                    chuse<span className="text-[#FFE600] text-3xl font-black">.</span>
                  </span>
                </Link>

                {/* Header Location & Fulfillment Selector Pill */}
                <button
                  type="button"
                  onClick={() => setIsFulfillmentModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200/80 active:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer max-w-[185px] sm:max-w-[225px]"
                  title="Change suburb or delivery vs in-store mode"
                  aria-label="Select suburb and fulfillment mode"
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="truncate">{fulfillmentSettings.suburb}</span>
                  <span className="hidden lg:inline-flex items-center gap-1 text-slate-500 font-medium shrink-0">
                    ·{' '}
                    {fulfillmentSettings.mode === 'deliveryApp' ? (
                      <>
                        <Truck className="w-3 h-3" /> Delivery
                      </>
                    ) : (
                      <>
                        <Store className="w-3 h-3" /> In-Store
                      </>
                    )}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                </button>
              </div>

              {/* Mobile Right Actions: Basket Helper + Settings (44x44 touch targets) */}
              <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAiWizardOpen(true)}
                  className="w-11 h-11 rounded-xl bg-slate-950 hover:bg-slate-800 active:scale-95 text-[#FFE600] flex items-center justify-center cursor-pointer transition-all"
                  title="Open Basket Helper"
                  aria-label="Open Basket Helper"
                >
                  <MessageSquareText className="w-[18px] h-[18px]" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateToTab('settings')}
                  className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                    activeTab === 'settings'
                      ? 'bg-slate-950 text-[#FFE600] border-slate-950'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                  }`}
                  title="Open Settings"
                  aria-label="Settings"
                >
                  {user?.avatarUrl ? (
                    <SafeAvatar
                      src={user.avatarUrl}
                      alt="Account"
                      className="w-6 h-6 rounded-full bg-slate-200 object-cover"
                    />
                  ) : (
                    <Settings className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>

            {/* Search Omnibar */}
            <div className="w-full sm:flex-1 sm:max-w-xl">
              <SearchOmnibar
                value={globalSearchTerm}
                onChange={(val) => {
                  setGlobalSearchTerm(val, true);
                }}
                onSearchSubmit={(query) => {
                  searchRealStorePricing(query);
                }}
                products={products}
                onSelectProduct={(p) => {
                  updateCatalogParams({ q: p.name, product: p.id }, true);
                }}
                onAddToBasket={(id) => {
                  addToBasket(id);
                }}
                onOpenBarcodeScanner={() => setIsBarcodeModalOpen(true)}
                isSearchingRealTime={isSearchingRealTime}
              />
            </div>

            {/* Desktop Right Utility Actions */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsAiWizardOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200/80 active:scale-[0.98] text-slate-900 border border-slate-200 font-semibold text-xs cursor-pointer transition-all"
                title="Open Basket Helper"
              >
                <MessageSquareText className="w-4 h-4 text-slate-700" />
                <span className="hidden lg:inline">Basket Helper</span>
              </button>

              {user ? (
                <button
                  type="button"
                  onClick={() => navigateToTab('settings')}
                  className="inline-flex items-center gap-2 min-h-[40px] px-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  <SafeAvatar
                    src={user.avatarUrl}
                    alt="User"
                    className="w-7 h-7 rounded-full bg-slate-200 border border-slate-200 object-cover"
                  />
                  <span className="hidden xl:inline max-w-[110px] truncate">{user.displayName}</span>
                </button>
              ) : (
                <Link
                  to="/auth"
                  className="inline-flex items-center min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Sign in
                </Link>
              )}

              <button
                id="header-cart-button"
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] text-slate-950 font-bold text-xs cursor-pointer transition-all border border-amber-300/80"
              >
                <ShoppingBag className="w-4 h-4 stroke-[2.2]" />
                <span className="font-sans font-bold tabular-nums">
                  {basketItemCount === 0
                    ? 'Basket (0)'
                    : `R${basketLowestTotal.toFixed(2)} (${basketItemCount})`}
                </span>
                {basketTotalSavings > 0 && (
                  <span className="hidden xl:inline-flex bg-emerald-700 text-white text-[10.5px] font-sans px-1.5 py-0.5 rounded-md font-bold tracking-tight tabular-nums">
                    Save R{basketTotalSavings.toFixed(0)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Desktop/Tablet Navigation Bar (compact for above-the-fold density) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-1 border-t border-slate-100 mt-1.5 pt-0.5 text-xs font-semibold overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'catalog' as ActiveTab, label: 'Groceries' },
                { id: 'specials' as ActiveTab, label: 'Specials' },
                { id: 'lists' as ActiveTab, label: 'Shopping Lists' },
                { id: 'stats' as ActiveTab, label: 'Price Index' },
                { id: 'settings' as ActiveTab, label: 'Settings' }
              ]
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateToTab(tab.id)}
                aria-current={activeTab === tab.id ? 'page' : undefined}
                className={`relative min-h-[36px] px-3 whitespace-nowrap transition-colors cursor-pointer rounded-lg ${
                  activeTab === tab.id
                    ? 'text-slate-950 font-bold'
                    : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-slate-950 rounded-full" />
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 pb-32 sm:pb-24">
        {(activeTab === 'catalog' || activeTab === 'specials') && (
          <div className="mb-2">
            <HeroPromos
              selectedStore={selectedStoreFilter}
              onSelectStore={(st) => {
                setSelectedStoreFilter(st, true);
              }}
              onOpenSpecials={() => navigateToTab('specials')}
              onOpenStats={() => navigateToTab('stats')}
            />
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === 'catalog' && (
              <ProductCatalog
                products={products}
                basket={basket}
                addToBasket={addToBasket}
                updateQuantity={updateQuantity}
                removeFromBasket={removeFromBasket}
                onSearchRealTime={searchRealStorePricing}
                isSearchingRealTime={isSearchingRealTime}
                searchError={searchError}
                externalSearchTerm={globalSearchTerm}
                onClearSearch={() => setGlobalSearchTerm('')}
                selectedStoreFilter={selectedStoreFilter}
                onSelectStoreFilter={setSelectedStoreFilter}
                selectedCategoryFilter={selectedCategoryFilter}
                onSelectCategoryFilter={setSelectedCategoryFilter}
                onOpenCart={() => setIsCartOpen(true)}
                onReportDiscrepancy={() => setIsReportModalOpen(true)}
                onOpenNearbyStores={() => setIsNearbyStoresModalOpen(true)}
                loyaltyCards={user?.loyaltyCards}
                initialInspectProductId={deepLinkedProductId}
                onInspectProductChange={setInspectProductParam}
              />
            )}

            {activeTab === 'specials' && (
              <InteractiveSpecialDeals
                products={products}
                addToBasket={addToBasket}
                updateQuantity={updateQuantity}
                removeFromBasket={removeFromBasket}
                basket={basket}
                onAddLiveProducts={handleAddLiveProducts}
              />
            )}

            {activeTab === 'lists' && (
              <ShoppingListsManager
                products={products}
                onAddToBasket={addToBasket}
                currentBasket={basket}
              />
            )}

            {activeTab === 'stats' && (
              <StatsDashboard
                products={products}
                basket={basket}
                onAddEssentialBasket={addMultipleToBasket}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                user={user}
                onUpdateUser={(updated) => {
                  setUser(updated);
                  try {
                    localStorage.setItem('sa_user_profile', JSON.stringify(updated));
                  } catch {}
                }}
                onLogout={async () => {
                  try {
                    await supabase.auth.signOut();
                  } catch (e) {
                    console.error('Supabase signOut failed', e);
                  }
                  setUser(null);
                  localStorage.removeItem('sa_user_profile');
                  localStorage.removeItem('supabase_token');
                  navigateToTab('catalog');
                }}
                onClearBasket={clearBasket}
                products={products}
                onUpdateProducts={saveProducts}
                fulfillmentSettings={fulfillmentSettings}
                onOpenFulfillmentModal={() => setIsFulfillmentModalOpen(true)}
                onOpenNearbyStoresModal={() => setIsNearbyStoresModalOpen(true)}
                onManualSyncCart={async () => {
                  const cloud = await fetchLatestBasket();
                  if (cloud) {
                    setBasket(cloud);
                    toast.success('Basket synced from cloud');
                  }
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>

        <footer className="mt-16 py-8 border-t border-slate-200 flex flex-col md:flex-row justify-between items-center text-center md:text-left gap-3 text-xs text-slate-500">
          <div>
            <span className="font-bold font-display text-slate-900 text-sm">chuse.</span> — South African Multi-Supermarket Price Comparison
          </div>
          <div className="flex gap-3 sm:gap-4 flex-wrap justify-center text-xs">
            <span>Checkers Sixty60</span>
            <span>•</span>
            <span>Pick n Pay ASAP!</span>
            <span>•</span>
            <span>Woolworths</span>
            <span>•</span>
            <span>Shoprite</span>
            <span>•</span>
            <span>SPAR</span>
            <span>•</span>
            <span>Boxer</span>
            <span>•</span>
            <span>Food Lover's</span>
          </div>
        </footer>
      </main>

      {/* Slide-over Cart Drawer with Store Exclusions, 7-Store Ranking, Delivery Tradeoff & AI CTA */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        basket={basket}
        products={products}
        province={fulfillmentSettings.suburb}
        updateQuantity={updateQuantity}
        removeFromBasket={removeFromBasket}
        clearBasket={clearBasket}
        onSwapItem={handleSwapItem}
        onOpenReceiptModal={(receipt) => {
          setActiveReceipt(receipt);
          setIsReceiptModalOpen(true);
        }}
        onOpenAiWizard={() => setIsAiWizardOpen(true)}
      />

      {/* Contextual Basket Helper Slide-Over Sheet */}
      <AnimatePresence>
        {isAiWizardOpen && (
          <div
            className="fixed inset-0 z-60 flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="chuse Basket Helper"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAiWizardOpen(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="bg-white rounded-t-2xl sm:rounded-2xl p-4 sm:p-6 pb-safe max-w-4xl w-full max-h-[90dvh] overflow-y-auto shadow-xl relative z-10 border border-slate-200"
            >
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-slate-950 text-[#FFE600] flex items-center justify-center">
                    <MessageSquareText className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-950 block leading-tight">
                      Basket Helper
                    </span>
                    <span className="text-xs text-slate-500">
                      Compare totals, store-brand swaps &amp; budget meals in Rands
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAiWizardOpen(false)}
                  className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-600 hover:text-slate-950 cursor-pointer transition-all"
                  aria-label="Close Basket Helper"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <AISavingsWizard
                products={products}
                basket={basket}
                user={user}
                onAuthRequest={() => {
                  setIsAiWizardOpen(false);
                  navigate('/auth');
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Till Slip Receipt Modal */}
      <ReceiptModal
        receipt={activeReceipt}
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
      />

      {/* Barcode Scanner Modal */}
      {isBarcodeModalOpen && (
        <BarcodeScanner
          products={products}
          isOpen={isBarcodeModalOpen}
          onClose={() => setIsBarcodeModalOpen(false)}
          onAddToBasket={(id) => {
            addToBasket(id);
          }}
        />
      )}

      {/* Embedded Price Discrepancy Reporter Modal */}
      {isReportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Report Price Discrepancy"
        >
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-3xl w-full p-5 pb-safe shadow-xl border border-slate-200 relative max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="font-bold text-base text-slate-950 font-display">Report a price discrepancy</h3>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-500 hover:text-slate-950 cursor-pointer transition-all"
                aria-label="Close Discrepancy Reporter"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <PriceDiscrepancyReporter products={products} />
          </div>
        </div>
      )}

      {/* Suburb & Fulfillment Selector Modal */}
      <FulfillmentModal
        isOpen={isFulfillmentModalOpen}
        onClose={() => setIsFulfillmentModalOpen(false)}
        settings={fulfillmentSettings}
        onSave={handleSaveFulfillment}
        onOpenNearbyStores={() => setIsNearbyStoresModalOpen(true)}
      />

      {/* Nearby Supermarket Branches Modal */}
      <NearbyStoresModal
        isOpen={isNearbyStoresModalOpen}
        onClose={() => setIsNearbyStoresModalOpen(false)}
        currentSelectedBranchId={fulfillmentSettings.activeStoreBranchId}
        onSelectStoreBranch={(branch) => {
          const currentCoords = getSavedOrFallbackCoordinates();
          if (currentCoords.source !== 'gps') {
            saveUserCoordinates({
              lat: branch.coordinates.lat,
              lng: branch.coordinates.lng,
              suburbName: branch.suburb,
              source: 'saved'
            });
          }
          const updated: FulfillmentSettings = {
            ...fulfillmentSettings,
            suburb:
              currentCoords.source === 'gps' && currentCoords.suburbName
                ? currentCoords.suburbName
                : branch.suburb,
            postalCode: currentCoords.postalCode || branch.postalCode,
            province: currentCoords.province || branch.province,
            hub: currentCoords.city || branch.city,
            activeStoreBranchId: branch.id,
            activeStoreBranchName: branch.name,
            distanceFormatted: branch.distanceFormatted
          };
          handleSaveFulfillment(updated);
        }}
      />

      {/* Unified Mobile Bottom Navigation Bar (md:hidden) */}
      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          navigateToTab(tab);
          if (tab === 'catalog') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenBarcodeScan={() => setIsBarcodeModalOpen(true)}
        basketCount={basketItemCount}
        basketTotal={basketLowestTotal}
      />
    </div>
  );
}

export default function App() {
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    localStorage.removeItem('theme');
  }, []);

  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);

  useEffect(() => {
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user;
      if (currentUser) {
        try {
          if (session?.access_token) {
            localStorage.setItem('supabase_token', session.access_token);
          }
          await loginUser(currentUser.id, currentUser.email || '');
          const backendProfile = await getCurrentUserProfile();
          const cachedProfile = localStorage.getItem('sa_user_profile');
          const cachedData = cachedProfile ? JSON.parse(cachedProfile) : null;
          const meta = currentUser.user_metadata || {};
          const userProfile: UserProfile = {
            displayName:
              backendProfile?.displayName ||
              cachedData?.displayName ||
              meta.displayName ||
              meta.full_name ||
              currentUser.email?.split('@')[0] ||
              'Member',
            email: backendProfile?.email || cachedData?.email || currentUser.email || '',
            avatarUrl:
              backendProfile?.avatarUrl ||
              cachedData?.avatarUrl ||
              meta.avatar_url ||
              `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(currentUser.email || '')}`,
            loyaltyCards: {
              checkers: false,
              pnp: false,
              woolworths: false,
              shoprite: false,
              spar: false,
              foodlovers: false,
              boxer: false,
              ...(cachedData?.loyaltyCards || {}),
              ...(backendProfile?.loyaltyCards || {})
            },
            loyaltyCardDetails:
              backendProfile?.loyaltyCardDetails || cachedData?.loyaltyCardDetails || {},
            preferences: backendProfile?.preferences || cachedData?.preferences,
            preferredStoreLocation:
              backendProfile?.preferredStoreLocation ||
              cachedData?.preferredStoreLocation ||
              meta.province ||
              'Gauteng'
          };
          setUser(userProfile);
          localStorage.setItem('sa_user_profile', JSON.stringify(userProfile));
        } catch (err) {
          console.error('Auth state change error:', err);
          const cachedProfile = localStorage.getItem('sa_user_profile');
          if (cachedProfile) {
            try {
              setUser(JSON.parse(cachedProfile));
              return;
            } catch {}
          }
          setUser(null);
          localStorage.removeItem('sa_user_profile');
        }
      } else {
        const cachedProfile = localStorage.getItem('sa_user_profile');
        if (cachedProfile) {
          try {
            const cachedData = JSON.parse(cachedProfile);
            if (cachedData && (cachedData.isGuest || cachedData.email === 'guest@chuse.co.za')) {
              setUser(cachedData);
              return;
            }
          } catch {}
        }
        setUser(null);
        localStorage.removeItem('sa_user_profile');
        localStorage.removeItem('supabase_token');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <Router>
      <Toaster theme="light" position="top-center" richColors closeButton />
      <Routes>
        <Route path="/" element={<MainPage user={user} setUser={setUser} />} />
        <Route path="/specials" element={<MainPage user={user} setUser={setUser} />} />
        <Route path="/lists" element={<MainPage user={user} setUser={setUser} />} />
        <Route path="/index" element={<MainPage user={user} setUser={setUser} />} />
        <Route path="/settings" element={<MainPage user={user} setUser={setUser} />} />
        <Route path="/auth" element={<AuthenticationPage setUser={setUser} />} />
        <Route path="*" element={<MainPage user={user} setUser={setUser} />} />
      </Routes>
    </Router>
  );
}
