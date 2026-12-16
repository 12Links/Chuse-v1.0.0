import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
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
import ProductCatalog from './components/ProductCatalog';
import { SafeAvatar } from './components/ui/SafeAvatar';
import { ChuseLogo } from './components/ui/ChuseLogo';
import CartDrawer from './components/CartDrawer';
import HeroPromos from './components/HeroPromos';
import { getCurrentReceipt } from './lib/receiptStorage';
import { supabase } from './lib/supabase';
import { getCurrentUserProfile, loginUser, syncBasket } from './lib/api';
import { FulfillmentModal, FulfillmentSettings } from './components/FulfillmentModal';
import { NearbyStoresModal } from './components/NearbyStoresModal';
import {
  fetchNearbyLiveBranches,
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
import { useCatalogData } from './hooks/useCatalogData';
import { hydrateTrackedStaplesFromSupabase } from './lib/priceTiming';
import { useTheme } from './hooks/useTheme';
import { triggerHaptic } from './lib/haptics';
import { computeBestSplitSummary } from './features/basket/basketUtils';
import { FloatingSplitPill } from './features/basket/FloatingSplitPill';
import { Skeleton } from './components/ui/skeleton';

const InteractiveSpecialDeals = lazy(() => import('./components/InteractiveSpecialDeals'));
const StatsDashboard = lazy(() => import('./components/StatsDashboard'));
const BarcodeScanner = lazy(() => import('./components/BarcodeScanner'));
const AuthenticationPage = lazy(() =>
  import('./components/AuthenticationPage').then((m) => ({ default: m.AuthenticationPage }))
);
const SettingsPage = lazy(() => import('./components/SettingsPage'));
const ShoppingListsManager = lazy(() => import('./components/ShoppingListsManager'));
const PriceDiscrepancyReporter = lazy(() => import('./components/PriceDiscrepancyReporter'));
const AISavingsWizard = lazy(() => import('./components/AISavingsWizard'));
const ReceiptModal = lazy(() =>
  import('./components/ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
);

function RouteSkeletonFallback() {
  return (
    <div className="space-y-4 py-4">
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    </div>
  );
}
import {
  ShoppingBag,
  MapPin,
  ChevronDown,
  X,
  Truck,
  Store,
  MessageSquareText,
  Settings,
  Sun,
  Moon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SAMSUNG_EASE, uxPageTransition } from './lib/motion';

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
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
}

function MainPage({ user, setUser, resolvedTheme, onToggleTheme }: MainPageProps) {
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

  const {
    products,
    isLoadingCatalog,
    isCatalogFullyLoaded,
    isSearchingRealTime,
    searchError,
    saveProducts,
    searchRealStorePricing,
  } = useCatalogData();
  const [basket, setBasket] = useState<BasketItem[]>([]);
  const lastLocalBasketMutationRef = useRef<number>(0);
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

  // Escape-to-close for Report Modal and Meal Planner Sheet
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

  useEffect(() => {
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

    // Warm live real-world nearby branches for saved coordinates immediately
    const initialCoords = getSavedOrFallbackCoordinates();
    fetchNearbyLiveBranches(initialCoords, { radiusKm: 15 }).catch(() => {});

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
          await fetchNearbyLiveBranches(bestCoords, { radiusKm: 15 }).catch(() => {});
          if (!isLocationEffectActive) return;
          const resolved = await resolveLocationWithReverseGeocode(bestCoords, 35);
          applyResolvedLocation(resolved);
        })
        .catch(() => {
          // Permission denied or GPS unavailable — keep saved or default location
        });
    }

    initNotificationService();

    const initialFetchAt = Date.now();
    fetchLatestBasket().then((latest) => {
      if (lastLocalBasketMutationRef.current > initialFetchAt) return;
      if (latest) {
        setBasket(latest);
      }
    });

    const cleanupResume = setupAutoSyncOnResume(() => {
      const resumeFetchAt = Date.now();
      fetchLatestBasket().then((refreshed) => {
        if (lastLocalBasketMutationRef.current > resumeFetchAt) return;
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

  const saveBasket = async (updatedBasket: BasketItem[]) => {
    const sanitized = updatedBasket.filter(item => item && item.productId && item.quantity > 0);
    lastLocalBasketMutationRef.current = Date.now();
    setBasket(sanitized);
    await pushBasketUpdate(sanitized);

    if (!user || user.isGuest) return;
    try {
      await syncBasket(sanitized);
    } catch {
      // Local and Supabase already updated
    }
  };

  const addToBasket = (productId: string) => {
    triggerHaptic('light');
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
    triggerHaptic('light');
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

  // Only count/price basket items that exist in the loaded catalog (prevents "R0.00 (3)" from retired IDs)
  const validBasketItems = useMemo(() => {
    const positiveItems = basket.filter(item => item && item.productId && item.quantity > 0);
    if (products.length === 0) return [];
    const productIds = new Set(products.map(p => p.id));
    return positiveItems.filter(item => productIds.has(item.productId));
  }, [basket, products]);

  // Once all catalog shards have finished loading, prune any retired/orphaned product IDs
  // from both localStorage and Supabase so stale counts never reappear.
  useEffect(() => {
    if (!isCatalogFullyLoaded || products.length === 0 || basket.length === 0) return;
    if (validBasketItems.length < basket.length) {
      saveBasket(validBasketItems);
    }
  }, [isCatalogFullyLoaded, products.length, basket, validBasketItems]);

  // Live basket metrics
  const basketItemCount = useMemo(
    () => validBasketItems.reduce((acc, item) => acc + item.quantity, 0),
    [validBasketItems]
  );

  const basketLowestTotal = useMemo(() => {
    if (validBasketItems.length === 0) return 0;
    let sum = 0;
    validBasketItems.forEach(item => {
      const prod = products.find(p => p.id === item.productId);
      if (!prod) return;
      const validPrices = prod.prices.filter(p => p.inStock && p.price > 0);
      if (validPrices.length > 0) {
        sum += Math.min(...validPrices.map(p => p.price)) * item.quantity;
      }
    });
    return sum;
  }, [validBasketItems, products]);

  const basketTotalSavings = useMemo(() => {
    if (validBasketItems.length === 0) return 0;
    let savings = 0;
    validBasketItems.forEach(item => {
      const prod = products.find(p => p.id === item.productId);
      if (!prod) return;
      const validPrices = prod.prices.filter(p => p.inStock && p.price > 0).map(p => p.price);
      if (validPrices.length > 1) {
        savings += (Math.max(...validPrices) - Math.min(...validPrices)) * item.quantity;
      }
    });
    return savings;
  }, [validBasketItems, products]);

  const bestSplitSummary = useMemo(
    () => computeBestSplitSummary(validBasketItems, products),
    [validBasketItems, products]
  );

  const handleSaveFulfillment = (newSettings: FulfillmentSettings) => {
    setFulfillmentSettings(newSettings);
    localStorage.setItem('sa_fulfillment_settings', JSON.stringify(newSettings));
    localStorage.setItem('sa_preferred_province', newSettings.province);
    if (user) {
      const updatedUser = { ...user, preferredStoreLocation: newSettings.province };
      setUser(updatedUser);
    }
    toast.success(`Location set to ${newSettings.suburb} (${newSettings.mode === 'deliveryApp' ? 'Delivery' : 'In-Store'})`);
  };

  return (
    <div
      id="chuse-container"
      className="min-h-dvh bg-[var(--surface)] text-[var(--text-primary)] font-sans selection:bg-[#FFE600] selection:text-black w-full max-w-full overflow-x-clip"
    >
      {/* Screen-reader live region for basket announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Samsung UX26 Inspired Architectural Header */}
      <header className="bg-[var(--surface-elevated)]/92 backdrop-blur-xl border-b border-[var(--border-subtle)] sticky top-0 z-30 w-full pt-safe px-safe transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3.5">
            {/* Brand + Location Trigger + Mobile Right Actions */}
            <div className="flex items-center justify-between w-full sm:w-auto gap-2 shrink-0">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <Link
                  to="/"
                  onClick={() => {
                    setSelectedStoreFilter('all');
                    setSelectedCategoryFilter('All');
                  }}
                  className="flex items-center min-h-[40px] pr-1 cursor-pointer shrink-0 group"
                  aria-label="Chuse home"
                >
                  <ChuseLogo size="md" className="transition-transform duration-200 group-hover:scale-105" />
                </Link>

                {/* Header Location & Pricing Mode Pill */}
                <button
                  type="button"
                  onClick={() => setIsFulfillmentModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-full bg-[var(--surface-muted)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer max-w-[215px] sm:max-w-[265px]"
                  title="Change suburb or delivery vs in-store pricing"
                  aria-label="Select suburb and pricing mode"
                >
                  <MapPin className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                  <span className="truncate">{fulfillmentSettings.suburb}</span>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={fulfillmentSettings.mode}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.2, ease: SAMSUNG_EASE }}
                      className="inline-flex items-center gap-1 text-[var(--text-secondary)] font-medium shrink-0"
                    >
                      ·{' '}
                      {fulfillmentSettings.mode === 'deliveryApp' ? 'Delivery' : 'In-Store'}
                    </motion.span>
                  </AnimatePresence>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                </button>
              </div>

              {/* Mobile Right Actions: Theme + Planner + Settings */}
              <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="w-10 h-10 rounded-full bg-[var(--surface-muted)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                >
                  {resolvedTheme === 'dark' ? (
                    <Sun className="w-[17px] h-[17px]" />
                  ) : (
                    <Moon className="w-[17px] h-[17px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsAiWizardOpen(true)}
                  className="w-10 h-10 rounded-full bg-black dark:bg-white text-white dark:text-black flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  title="Open Meal Planner"
                  aria-label="Open Meal Planner"
                >
                  <MessageSquareText className="w-[17px] h-[17px]" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateToTab('settings')}
                  className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                    activeTab === 'settings'
                      ? 'bg-[#FFE600] text-black border-[#E5C800]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-primary)]'
                  }`}
                  title="Open Settings"
                  aria-label="Settings"
                >
                  {user?.avatarUrl ? (
                    <SafeAvatar
                      src={user.avatarUrl}
                      alt="Account"
                      className="w-6 h-6 rounded-full bg-[var(--surface-muted)] object-cover"
                    />
                  ) : (
                    <Settings className="w-[17px] h-[17px]" />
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
                onClick={onToggleTheme}
                className="w-9 h-9 rounded-full bg-[var(--surface-muted)] hover:border-[#E5C800] border border-transparent text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-all active:scale-95"
                title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-label="Toggle color theme"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsAiWizardOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full bg-[var(--surface-muted)] hover:border-[#E5C800] border border-transparent text-[var(--text-primary)] font-semibold text-xs cursor-pointer transition-all active:scale-[0.98]"
                title="Open Meal Planner"
              >
                <MessageSquareText className="w-3.5 h-3.5 text-[#9A7B00] dark:text-[#FFE600]" />
                <span className="hidden lg:inline">Meal Planner</span>
              </button>

              {user ? (
                <button
                  type="button"
                  onClick={() => navigateToTab('settings')}
                  className="inline-flex items-center gap-2 min-h-[38px] px-2 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer transition-colors"
                >
                  <SafeAvatar
                    src={user.avatarUrl}
                    alt="User"
                    className="w-7 h-7 rounded-full bg-[var(--surface-muted)] border border-[var(--border-subtle)] object-cover"
                  />
                  <span className="hidden xl:inline max-w-[110px] truncate">{user.displayName}</span>
                </button>
              ) : (
                <Link
                  to="/auth"
                  className="inline-flex items-center min-h-[38px] px-3.5 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
                >
                  Sign in
                </Link>
              )}

              <button
                id="header-cart-button"
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="ux-btn-primary px-4 min-h-[38px] text-xs cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5 stroke-[2.2]" />
                <span className="font-sans font-bold tabular-nums">
                  {basketItemCount === 0
                    ? 'Basket (0)'
                    : `R${basketLowestTotal.toFixed(2)} (${basketItemCount})`}
                </span>
                {basketTotalSavings > 0 && (
                  <span
                    key={Math.round(basketTotalSavings)}
                    className="ux-badge-pop hidden xl:inline-flex bg-[#FFE600] text-black text-[10.5px] font-sans px-2 py-0.5 rounded-full font-bold tracking-tight tabular-nums"
                  >
                    Save R{basketTotalSavings.toFixed(0)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Desktop/Tablet Navigation Bar with Samsung UX26 Expanding Underlines */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-2 border-t border-[var(--border-subtle)] mt-2 pt-1 text-xs font-semibold overflow-x-auto no-scrollbar"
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
                className={`ux-underline-link min-h-[36px] px-3 whitespace-nowrap transition-colors duration-200 cursor-pointer ${
                  activeTab === tab.id
                    ? 'text-[var(--text-primary)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-4 pb-32 sm:pb-24">
        {(activeTab === 'catalog' || activeTab === 'specials') && (
          <div className="mb-3.5">
            <HeroPromos
              selectedStore={selectedStoreFilter}
              onSelectStore={(st) => {
                setSelectedStoreFilter(st, true);
              }}
              onOpenSpecials={activeTab !== 'specials' ? () => navigateToTab('specials') : undefined}
              onOpenStats={() => navigateToTab('stats')}
            />
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={uxPageTransition.initial}
            animate={uxPageTransition.animate}
            exit={uxPageTransition.exit}
            transition={uxPageTransition.transition}
          >
            {activeTab === 'catalog' && (
              <ProductCatalog
                products={products}
                basket={basket}
                addToBasket={addToBasket}
                updateQuantity={updateQuantity}
                removeFromBasket={removeFromBasket}
                onSearchRealTime={searchRealStorePricing}
                isLoadingCatalog={isLoadingCatalog}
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
              <Suspense fallback={<RouteSkeletonFallback />}>
                <InteractiveSpecialDeals
                  products={products}
                  addToBasket={addToBasket}
                  updateQuantity={updateQuantity}
                  removeFromBasket={removeFromBasket}
                  basket={basket}
                  onAddLiveProducts={handleAddLiveProducts}
                />
              </Suspense>
            )}

            {activeTab === 'lists' && (
              <Suspense fallback={<RouteSkeletonFallback />}>
                <ShoppingListsManager
                  products={products}
                  onAddToBasket={addToBasket}
                  currentBasket={basket}
                />
              </Suspense>
            )}

            {activeTab === 'stats' && (
              <Suspense fallback={<RouteSkeletonFallback />}>
                <StatsDashboard
                  products={products}
                  basket={basket}
                  onAddEssentialBasket={addMultipleToBasket}
                />
              </Suspense>
            )}

            {activeTab === 'settings' && (
              <Suspense fallback={<RouteSkeletonFallback />}>
                <SettingsPage
                  user={user}
                  onUpdateUser={(updated) => {
                    setUser(updated);
                  }}
                  onLogout={async () => {
                    try {
                      await supabase.auth.signOut();
                    } catch (e) {
                      console.error('Supabase signOut failed', e);
                    }
                    setUser(null);
                    try {
                      localStorage.removeItem('sa_user_profile');
                      localStorage.removeItem('supabase_token');
                      localStorage.removeItem('sa_access_token');
                    } catch {}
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
              </Suspense>
            )}
          </motion.div>
        </AnimatePresence>

        <footer className="mt-16 py-8 border-t border-[var(--border-subtle)] flex flex-col md:flex-row justify-between items-center text-center md:text-left gap-3 text-xs text-[var(--text-secondary)]">
          <div>
            <span className="font-bold font-display text-[var(--text-primary)] text-sm">
              chuse<span className="text-[#FFE600]">.</span>
            </span>{' '}
            — South African Multi-Supermarket Price Comparison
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
              initial={{ y: '100%', opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: '100%', opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              className="bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl max-w-5xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl relative z-10 border border-[var(--border-subtle)]"
            >
              <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] shrink-0">
                <div className="flex items-center gap-2">
                  <ChuseLogo size="sm" className="w-7 h-7" />
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Basket &amp; Meal Planner
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAiWizardOpen(false)}
                  className="w-8 h-8 rounded-full bg-[var(--surface-muted)] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/60 active:scale-95 flex items-center justify-center text-[var(--text-primary)] cursor-pointer transition-all"
                  aria-label="Close Meal Planner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-safe">
                <Suspense fallback={<RouteSkeletonFallback />}>
                  <AISavingsWizard
                    products={products}
                    basket={basket}
                    user={user}
                    onAuthRequest={() => {
                      setIsAiWizardOpen(false);
                      navigate('/auth');
                    }}
                  />
                </Suspense>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Till Slip Receipt Modal */}
      {isReceiptModalOpen && (
        <Suspense fallback={null}>
          <ReceiptModal
            receipt={activeReceipt}
            isOpen={isReceiptModalOpen}
            onClose={() => setIsReceiptModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Barcode Scanner Modal */}
      {isBarcodeModalOpen && (
        <Suspense fallback={null}>
          <BarcodeScanner
            products={products}
            isOpen={isBarcodeModalOpen}
            onClose={() => setIsBarcodeModalOpen(false)}
            onAddToBasket={(id) => {
              addToBasket(id);
            }}
          />
        </Suspense>
      )}

      {/* Embedded Price Discrepancy Reporter Modal */}
      {isReportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Report Price Discrepancy"
        >
          <div className="bg-[var(--surface-elevated)] rounded-t-3xl sm:rounded-3xl max-w-3xl w-full p-5 pb-safe shadow-2xl border border-[var(--border-subtle)] relative max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)] mb-4">
              <h3 className="font-bold text-base text-[var(--text-primary)] font-display">Report a price discrepancy</h3>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="w-10 h-10 rounded-full bg-[var(--surface-muted)] hover:opacity-85 active:scale-95 flex items-center justify-center text-[var(--text-primary)] cursor-pointer transition-all"
                aria-label="Close Discrepancy Reporter"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <Suspense fallback={<RouteSkeletonFallback />}>
              <PriceDiscrepancyReporter products={products} />
            </Suspense>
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

      {/* Sticky Floating Best-Split Summary Pill */}
      <FloatingSplitPill
        summary={bestSplitSummary}
        hidden={
          isCartOpen ||
          isAiWizardOpen ||
          isFulfillmentModalOpen ||
          isNearbyStoresModalOpen ||
          activeTab === 'settings'
        }
        onOpenCart={() => setIsCartOpen(true)}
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
  const { resolvedTheme, toggleTheme } = useTheme();

  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);

  useEffect(() => {
    // Scrub any legacy cleartext auth token / profile keys from localStorage
    try {
      localStorage.removeItem('supabase_token');
      localStorage.removeItem('sa_access_token');
      localStorage.removeItem('sa_user_profile');
    } catch {}

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user;
      if (currentUser) {
        const meta = currentUser.user_metadata || {};
        const fallbackProfile: UserProfile = {
          displayName:
            meta.displayName ||
            meta.full_name ||
            currentUser.email?.split('@')[0] ||
            'Member',
          email: currentUser.email || '',
          avatarUrl:
            meta.avatar_url ||
            `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(currentUser.id || 'chuse-member')}`,
          loyaltyCards: {
            checkers: false,
            pnp: false,
            woolworths: false,
            shoprite: false,
            spar: false,
            foodlovers: false,
            boxer: false,
            ...(meta.loyaltyCards || {})
          },
          loyaltyCardDetails: meta.loyaltyCardDetails || {},
          preferredStoreLocation: meta.province || 'Gauteng'
        };

        void hydrateTrackedStaplesFromSupabase();
        try {
          await loginUser(currentUser.id, currentUser.email || '');
          const backendProfile = await getCurrentUserProfile();
          const userProfile: UserProfile = {
            displayName: backendProfile?.displayName || fallbackProfile.displayName,
            email: backendProfile?.email || fallbackProfile.email,
            avatarUrl: backendProfile?.avatarUrl || fallbackProfile.avatarUrl,
            loyaltyCards: {
              ...fallbackProfile.loyaltyCards,
              ...(backendProfile?.loyaltyCards || {})
            },
            loyaltyCardDetails:
              backendProfile?.loyaltyCardDetails || fallbackProfile.loyaltyCardDetails,
            preferences: backendProfile?.preferences,
            preferredStoreLocation:
              backendProfile?.preferredStoreLocation || fallbackProfile.preferredStoreLocation
          };
          setUser(userProfile);
        } catch (err) {
          console.error('Auth state change error:', err);
          setUser(fallbackProfile);
        }
      } else {
        setUser(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <Router>
      <Toaster theme={resolvedTheme} position="top-center" richColors closeButton />
      <Routes>
        <Route path="/" element={<MainPage user={user} setUser={setUser} resolvedTheme={resolvedTheme} onToggleTheme={toggleTheme} />} />
        <Route path="/specials" element={<MainPage user={user} setUser={setUser} resolvedTheme={resolvedTheme} onToggleTheme={toggleTheme} />} />
        <Route path="/lists" element={<MainPage user={user} setUser={setUser} resolvedTheme={resolvedTheme} onToggleTheme={toggleTheme} />} />
        <Route path="/index" element={<MainPage user={user} setUser={setUser} resolvedTheme={resolvedTheme} onToggleTheme={toggleTheme} />} />
        <Route path="/settings" element={<MainPage user={user} setUser={setUser} resolvedTheme={resolvedTheme} onToggleTheme={toggleTheme} />} />
        <Route
          path="/auth"
          element={
            <Suspense fallback={<RouteSkeletonFallback />}>
              <AuthenticationPage setUser={setUser} />
            </Suspense>
          }
        />
        <Route path="*" element={<MainPage user={user} setUser={setUser} resolvedTheme={resolvedTheme} onToggleTheme={toggleTheme} />} />
      </Routes>
    </Router>
  );
}

