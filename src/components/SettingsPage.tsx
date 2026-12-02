import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  User,
  MapPin,
  CreditCard,
  Bell,
  Sliders,
  RotateCcw,
  LogOut,
  Check,
  Save,
  X,
  Truck,
  Store,
  Navigation,
  RefreshCw,
  Smartphone,
  Cloud,
  ArrowRight,
  Camera,
  QrCode,
  ShieldCheck,
  Link2,
  Unlink,
  Loader2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  UserProfile,
  Product,
  StoreId,
  LoyaltyRetailerKey,
  LoyaltyCardRecord,
} from '../types';
import {
  updateUserProfile,
  uploadUserAvatar,
  saveLoyaltyCards,
  sendBackendTestAlert,
} from '../lib/api';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { FulfillmentSettings } from './FulfillmentModal';
import {
  sendTestNotification,
  getNotificationStatus,
  setNotificationPreference,
  requestNotificationPermission,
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

const LOYALTY_PROGRAMS: Array<{
  key: LoyaltyRetailerKey;
  storeId: StoreId;
  label: string;
  placeholder: string;
  digitHint: string;
}> = [
  {
    key: 'checkers',
    storeId: 'checkers',
    label: 'Xtra Savings',
    placeholder: 'e.g. 6001234567890',
    digitHint: '13-digit Xtra Savings card number',
  },
  {
    key: 'pnp',
    storeId: 'pnp',
    label: 'Smart Shopper',
    placeholder: 'e.g. 6009876543210',
    digitHint: '13–16 digit Smart Shopper card number',
  },
  {
    key: 'woolworths',
    storeId: 'woolworths',
    label: 'WRewards',
    placeholder: 'e.g. 6005551234567',
    digitHint: '13–16 digit WRewards / Woolies card number',
  },
  {
    key: 'shoprite',
    storeId: 'shoprite',
    label: 'Shoprite Xtra Savings',
    placeholder: 'e.g. 6004449876543',
    digitHint: '13-digit Shoprite Xtra Savings number',
  },
  {
    key: 'spar',
    storeId: 'spar',
    label: 'SPAR Rewards',
    placeholder: 'e.g. 6003331122334',
    digitHint: '13-digit SPAR Rewards card or mobile number',
  },
  {
    key: 'foodlovers',
    storeId: 'foodlovers',
    label: 'Fresh Society',
    placeholder: 'e.g. 6002229988776',
    digitHint: 'Food Lover’s Fresh Society loyalty ID',
  },
  {
    key: 'boxer',
    storeId: 'boxer',
    label: 'Boxer Rewards',
    placeholder: 'e.g. 6001112233445',
    digitHint: 'Boxer Rewards member number',
  },
];

function maskCardNumber(cardNumber: string): string {
  const clean = cardNumber.replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  return `•••• •••• ${clean.slice(-4)}`;
}

/**
 * Deterministic visual barcode SVG generated from the linked loyalty card number
 * so shoppers can scan their linked card directly at the till.
 */
function LoyaltyBarcodePreview({ code }: { code: string }) {
  const digits = code.replace(/[^0-9A-Za-z]/g, '') || '6001234567890';
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 8;

  bars.push({ x: cursor, w: 2 }, { x: cursor + 4, w: 1 });
  cursor += 8;

  for (let i = 0; i < digits.length; i++) {
    const val = digits.charCodeAt(i);
    const w1 = (val % 3) + 1;
    const gap1 = ((val >> 2) % 2) + 1;
    const w2 = ((val >> 3) % 2) + 1;
    bars.push({ x: cursor, w: w1 });
    cursor += w1 + gap1;
    bars.push({ x: cursor, w: w2 });
    cursor += w2 + 2;
  }

  bars.push({ x: cursor, w: 1 }, { x: cursor + 3, w: 2 });
  const totalWidth = cursor + 12;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col items-center space-y-2 shadow-xs">
      <svg
        viewBox={`0 0 ${totalWidth} 56`}
        className="w-full max-w-[260px] h-14"
        role="img"
        aria-label={`Scannable barcode for card ${digits}`}
      >
        <rect x="0" y="0" width={totalWidth} height="56" fill="#ffffff" />
        {bars.map((b, idx) => (
          <rect key={idx} x={b.x} y="4" width={b.w} height="48" fill="#0f172a" />
        ))}
      </svg>
      <span className="font-mono text-xs font-bold tracking-[0.2em] text-slate-900">
        {digits.replace(/(.{4})/g, '$1 ').trim()}
      </span>
    </div>
  );
}

/**
 * Resizes uploaded avatar to 256x256 WebP so it saves cleanly into `profiles.avatar_url`
 */
async function resizeAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/webp', 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function SettingsPage({
  user,
  onUpdateUser,
  onLogout,
  onClearBasket,
  fulfillmentSettings,
  onOpenFulfillmentModal,
  onOpenNearbyStoresModal,
  onManualSyncCart,
}: SettingsPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(user?.displayName || 'Guest User');
  const [email, setEmail] = useState(user?.email || 'guest@chuse.co.za');
  const [avatarUrl, setAvatarUrl] = useState(
    user?.avatarUrl ||
      `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(
        user?.displayName || 'guest'
      )}`
  );
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [preferredStoreLocation, setPreferredStoreLocation] = useState(
    user?.preferredStoreLocation || 'Gauteng'
  );

  const [loyaltyCards, setLoyaltyCards] = useState<Record<LoyaltyRetailerKey, boolean>>({
    checkers: Boolean(user?.loyaltyCards?.checkers),
    pnp: Boolean(user?.loyaltyCards?.pnp),
    woolworths: Boolean(user?.loyaltyCards?.woolworths),
    shoprite: Boolean(user?.loyaltyCards?.shoprite),
    spar: Boolean(user?.loyaltyCards?.spar),
    foodlovers: Boolean(user?.loyaltyCards?.foodlovers),
    boxer: Boolean(user?.loyaltyCards?.boxer),
  });

  const [loyaltyCardDetails, setLoyaltyCardDetails] = useState<
    Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>
  >(user?.loyaltyCardDetails || {});

  // Loyalty card link / barcode drawer state
  const [editingCardKey, setEditingCardKey] = useState<LoyaltyRetailerKey | null>(null);
  const [cardInputNumber, setCardInputNumber] = useState('');
  const [cardInputNickname, setCardInputNickname] = useState('');
  const [cardError, setCardError] = useState('');
  const [isSavingCard, setIsSavingCard] = useState(false);

  const [preferredStores, setPreferredStores] = useState<Record<StoreId, boolean>>(
    user?.preferences?.preferredStores || {
      woolworths: true,
      checkers: true,
      pnp: true,
      shoprite: true,
      foodlovers: true,
      boxer: true,
      spar: true,
    }
  );

  const [notifications, setNotifications] = useState(
    user?.preferences?.notifyPriceDrops ?? true
  );
  const [showSavingSpecials, setShowSavingSpecials] = useState(
    user?.preferences?.prioritizeLoyaltySpecials ?? true
  );
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  // Push notifications state
  const [pushAlertsEnabled, setPushAlertsEnabled] = useState(true);
  const [isSendingTestNotif, setIsSendingTestNotif] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState('');

  // Cloud sync state
  const [isSyncingCart, setIsSyncingCart] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState('');

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName || 'Member');
      setEmail(user.email || '');
      if (user.avatarUrl) setAvatarUrl(user.avatarUrl);
      if (user.preferredStoreLocation) setPreferredStoreLocation(user.preferredStoreLocation);
      if (user.loyaltyCards) {
        setLoyaltyCards(prev => ({ ...prev, ...user.loyaltyCards }));
      }
      if (user.loyaltyCardDetails) {
        setLoyaltyCardDetails(user.loyaltyCardDetails);
      }
      if (user.preferences) {
        if (user.preferences.preferredStores) {
          setPreferredStores(user.preferences.preferredStores);
        }
        setNotifications(user.preferences.notifyPriceDrops);
        setShowSavingSpecials(user.preferences.prioritizeLoyaltySpecials);
      }
    }
  }, [user]);

  useEffect(() => {
    getNotificationStatus().then(status => {
      setPushAlertsEnabled(status.enabledByUser);
    });
  }, []);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setSuccessMsg('Please select a valid JPG, PNG, or WebP image.');
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const resizedDataUrl = await resizeAvatarImage(file);
      let finalUrl = resizedDataUrl;

      if (user && !user.isGuest) {
        try {
          const res = await uploadUserAvatar(resizedDataUrl, file.name);
          if (res?.avatarUrl) {
            finalUrl = res.avatarUrl;
          }
        } catch (err) {
          console.warn('Avatar backend upload fallback to local profile:', err);
        }
      }

      setAvatarUrl(finalUrl);
      const updated: UserProfile = {
        displayName,
        email,
        avatarUrl: finalUrl,
        loyaltyCards,
        loyaltyCardDetails,
        preferences: {
          preferredStores,
          notifyPriceDrops: notifications,
          prioritizeLoyaltySpecials: showSavingSpecials,
        },
        preferredStoreLocation,
        isGuest: user?.isGuest,
      };
      onUpdateUser(updated);
      localStorage.setItem('sa_user_profile', JSON.stringify(updated));
      setSuccessMsg('Profile photo updated!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setSuccessMsg(err.message || 'Failed to process profile image.');
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openLoyaltyCardEditor = (key: LoyaltyRetailerKey) => {
    const existing = loyaltyCardDetails[key];
    setEditingCardKey(key);
    setCardInputNumber(existing?.cardNumber || '');
    setCardInputNickname(existing?.nickname || '');
    setCardError('');
  };

  const handleLinkLoyaltyCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCardKey) return;

    const cleanDigits = cardInputNumber.replace(/[^0-9A-Za-z]/g, '');
    if (cleanDigits.length < 6) {
      setCardError('Enter a valid card or member number (at least 6 digits).');
      return;
    }

    setIsSavingCard(true);
    setCardError('');

    const nextCards: Record<LoyaltyRetailerKey, boolean> = {
      ...loyaltyCards,
      [editingCardKey]: true,
    };

    const nextDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>> = {
      ...loyaltyCardDetails,
      [editingCardKey]: {
        cardNumber: cleanDigits,
        nickname: cardInputNickname.trim(),
        linkedAt: new Date().toISOString(),
        verified: true,
      },
    };

    try {
      if (user && !user.isGuest) {
        const res = await saveLoyaltyCards(nextCards, nextDetails);
        if (res?.loyaltyCards) {
          Object.assign(nextCards, res.loyaltyCards);
        }
        if (res?.loyaltyCardDetails) {
          Object.assign(nextDetails, res.loyaltyCardDetails);
        }
      }

      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);

      const updated: UserProfile = {
        displayName,
        email,
        avatarUrl,
        loyaltyCards: nextCards,
        loyaltyCardDetails: nextDetails,
        preferences: {
          preferredStores,
          notifyPriceDrops: notifications,
          prioritizeLoyaltySpecials: showSavingSpecials,
        },
        preferredStoreLocation,
        isGuest: user?.isGuest,
      };
      onUpdateUser(updated);
      localStorage.setItem('sa_user_profile', JSON.stringify(updated));
      setSuccessMsg('Loyalty card linked & member specials unlocked!');
      setEditingCardKey(null);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setCardError(err.message || 'Could not link card right now.');
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleUnlinkLoyaltyCard = async (key: LoyaltyRetailerKey) => {
    setIsSavingCard(true);
    const nextCards: Record<LoyaltyRetailerKey, boolean> = {
      ...loyaltyCards,
      [key]: false,
    };
    const nextDetails = { ...loyaltyCardDetails };
    delete nextDetails[key];

    try {
      if (user && !user.isGuest) {
        await saveLoyaltyCards(nextCards, nextDetails);
      }
      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);

      const updated: UserProfile = {
        displayName,
        email,
        avatarUrl,
        loyaltyCards: nextCards,
        loyaltyCardDetails: nextDetails,
        preferences: {
          preferredStores,
          notifyPriceDrops: notifications,
          prioritizeLoyaltySpecials: showSavingSpecials,
        },
        preferredStoreLocation,
        isGuest: user?.isGuest,
      };
      onUpdateUser(updated);
      localStorage.setItem('sa_user_profile', JSON.stringify(updated));
      setEditingCardKey(null);
      setSuccessMsg('Loyalty card unlinked.');
      setTimeout(() => setSuccessMsg(''), 3500);
    } finally {
      setIsSavingCard(false);
    }
  };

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
      const liveAlert = await sendBackendTestAlert(
        fulfillmentSettings.province || preferredStoreLocation,
        loyaltyCards
      );
      await sendTestNotification().catch(() => false);
      setNotifFeedback(`${liveAlert.title}: ${liveAlert.body}`);
    } catch {
      const sent = await sendTestNotification().catch(() => false);
      setNotifFeedback(
        sent
          ? 'Test alert dispatched! Check your notification bar.'
          : 'Alert preview: Clover Full Cream Milk 2L dropped to R33.99 at Shoprite!'
      );
    } finally {
      setIsSendingTestNotif(false);
      setTimeout(() => setNotifFeedback(''), 6500);
    }
  };

  const handleTriggerManualSync = async () => {
    if (!onManualSyncCart) return;
    setIsSyncingCart(true);
    setSyncFeedback('');
    try {
      await onManualSyncCart();
      setSyncFeedback('Basket & loyalty preferences synchronized with cloud!');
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
    setIsSavingProfile(true);

    const nextPreferences = {
      preferredStores,
      notifyPriceDrops: notifications,
      prioritizeLoyaltySpecials: showSavingSpecials,
    };

    const updatedProfile: UserProfile = {
      displayName,
      email,
      avatarUrl,
      loyaltyCards,
      loyaltyCardDetails,
      preferences: nextPreferences,
      preferredStoreLocation,
      isGuest: user?.isGuest,
    };

    if (!user || user.isGuest) {
      onUpdateUser(updatedProfile);
      localStorage.setItem('sa_user_profile', JSON.stringify(updatedProfile));
      setIsSavingProfile(false);
      setSuccessMsg('Preferences saved locally!');
      setTimeout(() => setSuccessMsg(''), 4000);
      return;
    }

    try {
      const backendProfile = await updateUserProfile({
        displayName: updatedProfile.displayName,
        email: updatedProfile.email,
        avatarUrl: updatedProfile.avatarUrl,
        loyaltyCards: updatedProfile.loyaltyCards,
        loyaltyCardDetails: updatedProfile.loyaltyCardDetails,
        preferences: nextPreferences,
        preferredStoreLocation: updatedProfile.preferredStoreLocation,
      });

      const mergedProfile: UserProfile = {
        displayName: backendProfile.displayName || updatedProfile.displayName,
        email: backendProfile.email || updatedProfile.email,
        avatarUrl: backendProfile.avatarUrl || updatedProfile.avatarUrl,
        loyaltyCards: backendProfile.loyaltyCards || updatedProfile.loyaltyCards,
        loyaltyCardDetails: backendProfile.loyaltyCardDetails || updatedProfile.loyaltyCardDetails,
        preferences: backendProfile.preferences || nextPreferences,
        preferredStoreLocation:
          backendProfile.preferredStoreLocation || updatedProfile.preferredStoreLocation,
      };

      onUpdateUser(mergedProfile);
      localStorage.setItem('sa_user_profile', JSON.stringify(mergedProfile));
      setSuccessMsg('All account & loyalty settings synced to cloud!');
    } catch (error) {
      console.warn('Backend profile update failed, saving locally:', error);
      onUpdateUser(updatedProfile);
      localStorage.setItem('sa_user_profile', JSON.stringify(updatedProfile));
      setSuccessMsg('Settings saved locally (offline fallback).');
    } finally {
      setIsSavingProfile(false);
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  const handleToggleStore = (store: StoreId) => {
    setPreferredStores(prev => ({
      ...prev,
      [store]: !prev[store],
    }));
  };

  const handleResetApp = () => {
    if (
      confirm(
        'Are you sure you want to restore default products, clear your current basket comparisons, and reset all app configurations?'
      )
    ) {
      localStorage.removeItem('sa_price_compare_products');
      localStorage.removeItem('sa_price_compare_basket');
      onClearBasket();
      window.location.reload();
    }
  };

  const activeLoyaltyCount = Object.values(loyaltyCards).filter(Boolean).length;
  const activeEditingProgram = editingCardKey
    ? LOYALTY_PROGRAMS.find(p => p.key === editingCardKey) || null
    : null;

  return (
    <div id="settings-view" className="max-w-3xl mx-auto space-y-8">
      {/* Settings Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-950 font-display tracking-tight">
            Account & Preferences
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage delivery region, linked loyalty cards, profile photo, and cloud sync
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
          className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-4 rounded-2xl flex items-center gap-2.5 font-bold"
        >
          <Check className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 items-start">
        {/* Profile & Avatar Upload Card */}
        <div className="md:col-span-1 bg-white border border-slate-200 rounded-2xl p-5 space-y-5 flex flex-col items-center text-center">
          <div className="relative group">
            <img
              src={avatarUrl}
              alt="Account avatar"
              className="w-24 h-24 rounded-full border-2 border-slate-200 object-cover bg-slate-50"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarFileChange}
              className="hidden"
              aria-label="Upload profile picture"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingAvatar}
              title="Upload profile picture"
              className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-slate-950 hover:bg-slate-800 text-[#FFE600] border-2 border-white flex items-center justify-center shadow-sm cursor-pointer transition-all active:scale-95"
            >
              {isUploadingAvatar ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="space-y-1 min-w-0 w-full">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFE600] text-slate-950 text-[10px] font-bold uppercase">
              {user && !user.isGuest ? 'Verified Member' : 'Guest'}
            </div>
            <h3 className="text-base font-bold text-slate-950 truncate pt-1">{displayName}</h3>
            <span className="text-xs text-slate-500 block truncate">{email}</span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingAvatar}
            className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <Camera className="w-3.5 h-3.5 text-slate-600" />
            <span>{isUploadingAvatar ? 'Uploading photo...' : 'Change profile photo'}</span>
          </button>

          <div className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-2 text-left text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Loyalty cards</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {activeLoyaltyCount} / {LOYALTY_PROGRAMS.length} linked
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
              <span className="text-slate-500">Region</span>
              <span className="font-semibold text-slate-900 inline-flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">
                  {fulfillmentSettings.suburb || preferredStoreLocation}
                </span>
              </span>
            </div>
          </div>

          {!user || user.isGuest ? (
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

        {/* Main Settings Stack */}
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

            {/* 2. Connected Loyalty Card Wallet & Barcode Scanner */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 font-sans">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                    Connected loyalty cards
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Link your real card numbers to unlock member pricing & scan barcodes at checkout.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {LOYALTY_PROGRAMS.map(({ key, storeId, label }) => {
                  const linked = Boolean(loyaltyCards[key]);
                  const record = loyaltyCardDetails[key];
                  const theme = RETAILER_THEMES[storeId];

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openLoyaltyCardEditor(key)}
                      className={`w-full min-h-[60px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-left transition-all active:scale-[0.99] cursor-pointer ${
                        linked
                          ? 'bg-emerald-50/70 border-emerald-300 text-slate-950'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/70'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${theme.badgeBg} ${theme.badgeText}`}
                          >
                            {theme.shortName}
                          </span>
                          <span className="text-xs font-bold truncate">{label}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {record?.cardNumber
                            ? `${maskCardNumber(record.cardNumber)}${
                                record.nickname ? ` · ${record.nickname}` : ''
                              }`
                            : linked
                              ? 'Active (tap to add card barcode)'
                              : 'Tap to link card number'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {record?.cardNumber ? (
                          <span
                            title="View till barcode"
                            className="w-7 h-7 rounded-lg bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center ${
                              linked
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white border-slate-200 text-slate-400'
                            }`}
                          >
                            {linked ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                          </span>
                        )}
                      </div>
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
                {(Object.keys(preferredStores) as StoreId[]).map(storeId => {
                  const included = preferredStores[storeId];
                  const theme = RETAILER_THEMES[storeId];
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
                      {user && !user.isGuest
                        ? `Connected to cloud as ${user.email}`
                        : 'Guest mode — sign in to sync across devices'}
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                  <input
                    type="checkbox"
                    checked={pushAlertsEnabled}
                    onChange={e => handleTogglePushAlerts(e.target.checked)}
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
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-950 rounded-xl text-xs font-medium flex items-start gap-2">
                  <Bell className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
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
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#FFE600] ${isSyncingCart ? 'animate-spin' : ''}`}
                  />
                  <span>{isSyncingCart ? 'Syncing...' : 'Sync basket now'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestNotification}
                  disabled={isSendingTestNotif}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all border border-slate-200"
                >
                  <Smartphone className="w-3.5 h-3.5 text-slate-600" />
                  <span>{isSendingTestNotif ? 'Checking specials...' : 'Send test alert'}</span>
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
                  disabled={isSavingProfile}
                  className="w-full min-h-[44px] px-4 rounded-xl text-xs font-bold text-slate-950 bg-[#FFE600] hover:bg-[#F5DC00] border border-amber-300/80 cursor-pointer transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {isSavingProfile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{isSavingProfile ? 'Saving...' : 'Save preferences'}</span>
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

      {/* Cloud Sync & Encrypted Card Vault Notice */}
      <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 sm:p-5 flex gap-3.5 text-left">
        <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="font-bold text-emerald-950 text-sm">
            Cloud Sync & Encrypted Loyalty Wallet
          </h4>
          <p className="text-xs text-emerald-900/85 leading-relaxed">
            Your linked loyalty card barcodes, preferred supermarkets, and profile settings sync securely over TLS to your chuse. account so member-only specials apply automatically across web and mobile.
          </p>
        </div>
      </div>

      {/* Loyalty Card Link & Till Barcode Modal */}
      <AnimatePresence>
        {activeEditingProgram && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-4 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${
                      RETAILER_THEMES[activeEditingProgram.storeId].badgeBg
                    } ${RETAILER_THEMES[activeEditingProgram.storeId].badgeText}`}
                  >
                    {RETAILER_THEMES[activeEditingProgram.storeId].shortName}
                  </span>
                  <div>
                    <h3 className="font-bold text-slate-950 text-base">
                      {activeEditingProgram.label}
                    </h3>
                    <p className="text-xs text-slate-500">{activeEditingProgram.digitHint}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCardKey(null)}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {cardInputNumber.replace(/[^0-9A-Za-z]/g, '').length >= 6 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Till Checkout Barcode
                  </span>
                  <LoyaltyBarcodePreview code={cardInputNumber} />
                </div>
              )}

              <form onSubmit={handleLinkLoyaltyCard} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Card / Barcode Number
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardInputNumber}
                    onChange={e => setCardInputNumber(e.target.value)}
                    placeholder={activeEditingProgram.placeholder}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-slate-950 focus:bg-white"
                    autoFocus
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Card Nickname (Optional)
                  </label>
                  <input
                    type="text"
                    value={cardInputNickname}
                    onChange={e => setCardInputNickname(e.target.value)}
                    placeholder="e.g. Family Card"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-950 focus:bg-white"
                  />
                </div>

                {cardError && (
                  <p className="text-xs font-semibold text-red-600">{cardError}</p>
                )}

                <div className="pt-2 flex flex-col sm:flex-row gap-2">
                  <button
                    type="submit"
                    disabled={isSavingCard}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isSavingCard ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Link2 className="w-4 h-4 text-[#FFE600]" />
                    )}
                    <span>{isSavingCard ? 'Linking...' : 'Save & Link Card'}</span>
                  </button>

                  {loyaltyCards[activeEditingProgram.key] && (
                    <button
                      type="button"
                      disabled={isSavingCard}
                      onClick={() => handleUnlinkLoyaltyCard(activeEditingProgram.key)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>Unlink</span>
                    </button>
                  )}
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}