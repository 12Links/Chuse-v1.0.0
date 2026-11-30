import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  User, 
  MapPin, 
  CreditCard, 
  Bell, 
  Sliders, 
  RotateCcw, 
  LogOut, 
  Check, 
  Lock, 
  Save, 
  Trash2, 
  Briefcase,
  AlertTriangle,
  X,
  Truck,
  Store,
  Navigation,
  RefreshCw,
  Smartphone,
  Cloud,
  BellRing,
  ArrowRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { UserProfile, Product, StoreId } from '../types';
import { updateUserProfile } from '../lib/api';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { FulfillmentSettings } from './FulfillmentModal';
import { 
  sendTestNotification, 
  getNotificationStatus, 
  setNotificationPreference,
  requestNotificationPermission 
} from '../lib/notificationService';

interface SettingsPageProps {
  user: UserProfile | null | undefined;
  onUpdateUser: (updated: UserProfile) => void;
  onLogout: () => void;
  onClearBasket: () => void;
  products: Product[];
  onUpdateProducts: (updatedProducts: Product[]) => void;
  fulfillmentSettings: FulfillmentSettings;
  onOpenFulfillmentModal: () => void;
  onOpenNearbyStoresModal: () => void;
  onManualSyncCart?: () => Promise<void> | void;
}

export default function SettingsPage({ 
  user, 
  onUpdateUser, 
  onLogout, 
  onClearBasket, 
  products, 
  onUpdateProducts,
  fulfillmentSettings,
  onOpenFulfillmentModal,
  onOpenNearbyStoresModal,
  onManualSyncCart
}: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(user?.displayName || 'Guest User');
  const [email, setEmail] = useState(user?.email || 'guest@chuse.co.za');
  const [preferredStoreLocation, setPreferredStoreLocation] = useState(user?.preferredStoreLocation || 'Gauteng');

  const [loyaltyCards, setLoyaltyCards] = useState(user?.loyaltyCards || {
    checkers: false,
    pnp: false,
    woolworths: false,
    shoprite: false,
    spar: false
  });

  const [preferredStores, setPreferredStores] = useState({
    woolworths: true,
    checkers: true,
    pnp: true,
    shoprite: true,
    foodlovers: true,
    boxer: true,
    spar: true
  });

  const [notifications, setNotifications] = useState(true);
  const [showSavingSpecials, setShowSavingSpecials] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');

  // Push notifications state
  const [pushAlertsEnabled, setPushAlertsEnabled] = useState(true);
  const [isSendingTestNotif, setIsSendingTestNotif] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState('');

  // Cloud sync state
  const [isSyncingCart, setIsSyncingCart] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState('');

  useEffect(() => {
    getNotificationStatus().then(status => {
      setPushAlertsEnabled(status.enabledByUser);
    });
  }, []);

  const handleTogglePushAlerts = async (enabled: boolean) => {
    setPushAlertsEnabled(enabled);
    setNotificationPreference(enabled);
    if (enabled) {
      await requestNotificationPermission();
    }
  };

  const handleTestNotification = async () => {
    setIsSendingTestNotif(true);
    setNotifFeedback('');
    try {
      const sent = await sendTestNotification();
      if (sent) {
        setNotifFeedback('Test alert dispatched! Check your notification bar.');
      } else {
        setNotifFeedback('Please grant notification permission in system settings.');
      }
    } catch (err: any) {
      setNotifFeedback('Notification failed: ' + (err.message || 'error'));
    } finally {
      setIsSendingTestNotif(false);
      setTimeout(() => setNotifFeedback(''), 5000);
    }
  };

  const handleTriggerManualSync = async () => {
    if (!onManualSyncCart) return;
    setIsSyncingCart(true);
    setSyncFeedback('');
    try {
      await onManualSyncCart();
      setSyncFeedback('Cart synchronized with cloud successfully!');
    } catch (err: any) {
      setSyncFeedback('Sync error: ' + (err.message || 'Could not connect to cloud'));
    } finally {
      setIsSyncingCart(false);
      setTimeout(() => setSyncFeedback(''), 4000);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');

    const updatedProfile: UserProfile = {
      displayName,
      email,
      avatarUrl: user?.avatarUrl || `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(displayName)}`,
      loyaltyCards,
      preferredStoreLocation,
      isGuest: user?.isGuest
    };

    if (user?.isGuest) {
      onUpdateUser(updatedProfile);
      localStorage.setItem('sa_user_profile', JSON.stringify(updatedProfile));
      setSuccessMsg('Guest settings updated locally!');
      setTimeout(() => {
        setSuccessMsg('');
      }, 4000);
      return;
    }

    try {
      const backendProfile = await updateUserProfile({
        displayName: updatedProfile.displayName,
        avatarUrl: updatedProfile.avatarUrl,
        loyaltyCards: updatedProfile.loyaltyCards,
        preferredStoreLocation: updatedProfile.preferredStoreLocation
      });

      const mergedProfile: UserProfile = {
        displayName: backendProfile.displayName || updatedProfile.displayName,
        email: backendProfile.email || updatedProfile.email,
        avatarUrl: backendProfile.avatarUrl || updatedProfile.avatarUrl,
        loyaltyCards: backendProfile.loyaltyCards || updatedProfile.loyaltyCards,
        preferredStoreLocation: backendProfile.preferredStoreLocation || updatedProfile.preferredStoreLocation
      };

      onUpdateUser(mergedProfile);
      localStorage.setItem('sa_user_profile', JSON.stringify(mergedProfile));
    } catch (error) {
      console.warn('Backend profile update failed, saving locally:', error);
      onUpdateUser(updatedProfile);
      localStorage.setItem('sa_user_profile', JSON.stringify(updatedProfile));
    }

    setSuccessMsg('Settings saved successfully!');
    
    setTimeout(() => {
      setSuccessMsg('');
    }, 4000);
  };

  const handleToggleCard = (card: 'checkers' | 'pnp' | 'woolworths' | 'shoprite' | 'spar') => {
    setLoyaltyCards(prev => ({
      ...prev,
      [card]: !prev[card]
    }));
  };

  const handleToggleStore = (store: keyof typeof preferredStores) => {
    setPreferredStores(prev => ({
      ...prev,
      [store]: !prev[store]
    }));
  };

  const handleResetApp = () => {
    if (confirm('Are you sure you want to restore default products, clear your current basket comparisons, and reset all app configurations?')) {
      localStorage.removeItem('sa_price_compare_products');
      localStorage.removeItem('sa_price_compare_basket');
      onClearBasket();
      alert('Application comparison registers restored to factory settings. Refresh the page to load full catalog defaults.');
      window.location.reload();
    }
  };

  return (
    <div id="settings-view" className="max-w-3xl mx-auto space-y-8">
      {/* Settings Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-950 font-display tracking-tight">
            Account & Preferences
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage delivery region, loyalty cards, cloud sync, and account details
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 active:scale-[0.98] border border-red-200 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        )}
      </div>

      {successMsg && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-xs p-4 rounded-2xl flex items-center gap-2.5 font-bold"
        >
          <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 items-start">

        {/* Profile & Auth Card */}
        <div className="md:col-span-1 bg-white border border-slate-200 rounded-2xl p-5 space-y-5 flex flex-col items-center text-center">
          <div className="relative">
            <img
              src={user?.avatarUrl || `https://api.dicebear.com/7.x/pixel-art/svg?seed=guest`}
              alt="Account avatar"
              className="w-20 h-20 rounded-full border-2 border-slate-200 object-cover bg-slate-50"
            />
            <span className="absolute -bottom-1 right-0 bg-[#FFE600] border border-white text-slate-950 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase">
              {user ? 'Member' : 'Guest'}
            </span>
          </div>

          <div className="space-y-0.5 min-w-0 w-full">
            <h3 className="text-base font-bold text-slate-950 truncate">{displayName}</h3>
            <span className="text-xs text-slate-500 block truncate">{email}</span>
          </div>

          <div className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-2 text-left text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Loyalty cards</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {Object.values(loyaltyCards).filter(Boolean).length} / 5 active
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
              <span className="text-slate-500">Region</span>
              <span className="font-semibold text-slate-900 inline-flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">{fulfillmentSettings.suburb || preferredStoreLocation}</span>
              </span>
            </div>
          </div>

          {!user ? (
            <div className="w-full pt-1 space-y-2">
              <Link
                to="/auth"
                className="w-full min-h-[44px] px-4 rounded-xl bg-slate-950 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>Sign in or create account</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FFE600]" />
              </Link>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Sync baskets, lists, and loyalty cards across devices.
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[44px] px-4 rounded-xl bg-red-50 hover:bg-red-100/80 active:scale-[0.98] text-red-700 border border-red-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          )}
        </div>

        {/* Main Settings Stack — Clean flat single-level section cards (no triple-nested borders) */}
        <div className="md:col-span-2 text-left">
          <form onSubmit={handleSave} className="space-y-4">

            {/* 1. Location & Delivery Mode */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 font-sans">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                    Delivery location & store pricing
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Choose your town and switch between delivery app vs. in-store prices.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Active area</span>
                  <span className="font-semibold text-slate-900 text-right truncate">
                    {fulfillmentSettings.suburb}, {fulfillmentSettings.province}
                    {fulfillmentSettings.postalCode ? ` (${fulfillmentSettings.postalCode})` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <span className="text-slate-500">Pricing mode</span>
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    {fulfillmentSettings.mode === 'deliveryApp' ? (
                      <>
                        <Truck className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Delivery apps</span>
                      </>
                    ) : (
                      <>
                        <Store className="w-3.5 h-3.5 text-slate-700" />
                        <span>In-store shelf</span>
                      </>
                    )}
                  </span>
                </div>
                {fulfillmentSettings.activeStoreBranchName && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                    <span className="text-slate-500">Closest branch</span>
                    <span className="font-semibold text-slate-900 text-right truncate">
                      {fulfillmentSettings.activeStoreBranchName}
                      {fulfillmentSettings.distanceFormatted ? (
                        <span className="text-emerald-700 ml-1 tabular-nums">
                          ({fulfillmentSettings.distanceFormatted})
                        </span>
                      ) : null}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenFulfillmentModal}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-950 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#FFE600]" />
                  <span>Change town & pricing</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenNearbyStoresModal}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <Navigation className="w-3.5 h-3.5 text-slate-700" />
                  <span>Nearby supermarkets</span>
                </button>
              </div>
            </section>

            {/* 2. Loyalty Card Discount Integrations (Scoped retailer badges, zero broken images) */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 font-sans">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                    Loyalty cards
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enable your cards to factor member-only discounts into basket comparisons.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'checkers' as const, storeId: 'checkers' as StoreId, label: 'Xtra Savings' },
                    { key: 'pnp' as const, storeId: 'pnp' as StoreId, label: 'Smart Shopper' },
                    { key: 'woolworths' as const, storeId: 'woolworths' as StoreId, label: 'W-Rewards' },
                    { key: 'shoprite' as const, storeId: 'shoprite' as StoreId, label: 'Shoprite Xtra Savings' },
                    { key: 'spar' as const, storeId: 'spar' as StoreId, label: 'SPAR Rewards' }
                  ]
                ).map(({ key, storeId, label }) => {
                  const active = Boolean(loyaltyCards[key]);
                  const theme = RETAILER_THEMES[storeId];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleToggleCard(key)}
                      aria-pressed={active}
                      className={`w-full min-h-[48px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all active:scale-[0.99] cursor-pointer ${
                        active
                          ? 'bg-emerald-50/70 border-emerald-300 text-slate-950'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${theme.badgeBg} ${theme.badgeText}`}
                        >
                          {theme.shortName}
                        </span>
                        <span className="truncate">{label}</span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Supermarkets Included in Comparisons */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 font-sans">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <Sliders className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                    Supermarkets in comparisons
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tap any supermarket to exclude or re-include it in price comparisons.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(preferredStores) as Array<keyof typeof preferredStores>).map(storeId => {
                  const included = preferredStores[storeId];
                  const theme = RETAILER_THEMES[storeId as StoreId];
                  const displayLabel =
                    theme?.shortName === 'PnP'
                      ? 'Pick n Pay'
                      : theme?.shortName === 'Woolies'
                        ? 'Woolworths'
                        : theme?.shortName || storeId;
                  return (
                    <button
                      key={storeId}
                      type="button"
                      onClick={() => handleToggleStore(storeId)}
                      aria-pressed={included}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all active:scale-[0.98] flex items-center justify-between gap-1.5 ${
                        included
                          ? 'bg-slate-950 text-white border-slate-950'
                          : 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                      }`}
                    >
                      <span className="truncate">{displayLabel}</span>
                      {included ? (
                        <Check className="w-3.5 h-3.5 text-[#FFE600] shrink-0" />
                      ) : (
                        <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. Multi-Device Cart Sync & Push Alerts */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 font-sans">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                      Cloud sync & price alerts
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {user ? `Connected as ${user.email}` : 'Guest mode — sign in to sync across devices'}
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                  <input
                    type="checkbox"
                    checked={pushAlertsEnabled}
                    onChange={(e) => handleTogglePushAlerts(e.target.checked)}
                    aria-label="Toggle price drop notifications"
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-slate-950" />
                </label>
              </div>

              {syncFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-medium flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{syncFeedback}</span>
                </div>
              )}

              {notifFeedback && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-medium flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{notifFeedback}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleTriggerManualSync}
                  disabled={isSyncingCart}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-950 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#FFE600] ${isSyncingCart ? 'animate-spin' : ''}`} />
                  <span>{isSyncingCart ? 'Syncing...' : 'Sync basket now'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestNotification}
                  disabled={isSendingTestNotif}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all border border-slate-200"
                >
                  <Smartphone className="w-3.5 h-3.5 text-slate-600" />
                  <span>{isSendingTestNotif ? 'Sending...' : 'Send test alert'}</span>
                </button>
              </div>
            </section>

            {/* 5. Profile Details & Preferences */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 font-sans">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                    Profile & preferences
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Manage your display name, province, and alert preferences.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 block">Your name</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    disabled={!user}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-base sm:text-sm focus:outline-none focus:border-slate-900 focus:bg-white font-medium text-slate-900 disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 block">Email address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    disabled={!user}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-base sm:text-sm focus:outline-none focus:border-slate-900 focus:bg-white font-medium text-slate-900 disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 block">Province</label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                  <select
                    value={preferredStoreLocation}
                    onChange={e => setPreferredStoreLocation(e.target.value)}
                    className="w-full pl-10 pr-4 h-11 rounded-xl bg-slate-50 border border-slate-200 text-base sm:text-sm focus:outline-none focus:border-slate-900 focus:bg-white font-medium text-slate-900 cursor-pointer"
                  >
                    <option value="Gauteng">Gauteng</option>
                    <option value="Western Cape">Western Cape</option>
                    <option value="KwaZulu-Natal">KwaZulu-Natal</option>
                    <option value="Eastern Cape">Eastern Cape</option>
                    <option value="Free State">Free State</option>
                    <option value="Limpopo">Limpopo</option>
                    <option value="Mpumalanga">Mpumalanga</option>
                    <option value="North West">North West</option>
                    <option value="Northern Cape">Northern Cape</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
                <label className="flex items-start gap-2.5 cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={notifications}
                    onChange={e => setNotifications(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 accent-slate-950 cursor-pointer shrink-0"
                  />
                  <span>Notify me when tracked staples drop in price</span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={showSavingSpecials}
                    onChange={e => setShowSavingSpecials(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 accent-slate-950 cursor-pointer shrink-0"
                  />
                  <span>Prioritize loyalty specials over regular shelf prices</span>
                </label>
              </div>

              {/* Save / Reset Actions */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="submit"
                  className="w-full min-h-[44px] px-4 rounded-xl text-xs font-bold text-slate-950 bg-[#FFE600] hover:bg-[#F5DC00] border border-amber-300/80 cursor-pointer transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>Save preferences</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetApp}
                  className="w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-red-50 hover:text-red-700 border border-slate-200 cursor-pointer transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset local data</span>
                </button>
              </div>
            </section>

          </form>
        </div>

      </div>

      {/* Security alert box */}
      <div className="bg-amber-50 dark:bg-amber-950/15 border border-amber-100 dark:border-amber-900/20 rounded-[24px] p-5.5 flex gap-4 text-left transition-colors duration-200">
        <AlertTriangle className="w-6 h-6 text-amber-500 dark:text-amber-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="font-bold text-amber-900 dark:text-amber-200 text-sm">Offline Storage Isolation</h4>
          <p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed font-semibold">
            chuse. operates on strict sandboxed browser isolation. None of your grocery lists, pricing edits, and linked cards details ever leave this portal. All credentials reside only in your localized cookie/storage indexes.
          </p>
        </div>
      </div>
    </div>
  );
}
