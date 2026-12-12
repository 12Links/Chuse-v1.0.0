import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  MapPin,
  CreditCard,
  Sliders,
  Bell,
  Save,
  Check,
  Loader2,
  Camera,
  LogOut,
  LifeBuoy,
} from 'lucide-react';
import { SafeAvatar } from './ui/SafeAvatar';
import { HelpSupportModal } from './HelpSupportModal';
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
  sendBackendTestAlert,
} from '../lib/api';
import {
  loadLocalLoyaltyWallet,
  syncWalletToSupabase,
  hydrateWalletFromSupabase,
} from '../lib/loyaltySync';
import { isSupabaseConfigured } from '../lib/supabase';
import { detectBarcodeFromSource, detectBarcodeFromImageFile } from '../lib/barcodeScanner';
import { FulfillmentSettings } from './FulfillmentModal';
import {
  sendTestNotification,
  getNotificationStatus,
  setNotificationPreference,
  requestNotificationPermission,
} from '../lib/notificationService';
import { useTheme } from '../hooks/useTheme';
import { triggerHaptic } from '../lib/haptics';
import {
  DEFAULT_GUEST_AVATAR,
  LOYALTY_PROGRAMS,
  processAvatarFileToCanvas,
  sanitizeSafeImageUrl,
  type LoyaltyProgramMeta,
  type SettingsTabId,
} from '../features/settings/constants';
import { LoyaltyWalletSection } from '../features/settings/LoyaltyWalletSection';
import {
  LoyaltyCardModal,
  SingleBarcodeSheet,
} from '../features/settings/LoyaltyCardModal';
import { TillWalletModal } from '../features/settings/TillWalletModal';
import {
  AlertsPrivacySection,
  BudgetDietSection,
  LocationPricingSection,
  ProfileSection,
} from '../features/settings/SettingsSections';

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

const SETTINGS_TABS: Array<{ id: SettingsTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'loyalty', label: 'Loyalty Wallet', icon: CreditCard },
  { id: 'budget', label: 'Budget & Diet', icon: Sliders },
  { id: 'location', label: 'Stores & Area', icon: MapPin },
  { id: 'alerts', label: 'Alerts & Privacy', icon: Bell },
  { id: 'profile', label: 'Profile & Theme', icon: User },
];

export default function SettingsPage({
  user,
  onUpdateUser,
  onLogout,
  onClearBasket,
  products,
  fulfillmentSettings,
  onOpenFulfillmentModal,
  onOpenNearbyStoresModal,
  onManualSyncCart,
}: SettingsPageProps) {
  const { theme, setTheme } = useTheme();
  const [activeSection, setActiveSection] = useState<SettingsTabId>('loyalty');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const scannerStreamRef = useRef<MediaStream | null>(null);

  const [displayName, setDisplayName] = useState(user?.displayName || 'Guest Shopper');
  const [email, setEmail] = useState(user?.email || 'guest@chuse.co.za');
  const [avatarUrl, setAvatarUrl] = useState<string>(
    sanitizeSafeImageUrl(user?.avatarUrl || DEFAULT_GUEST_AVATAR)
  );
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [preferredStoreLocation, setPreferredStoreLocation] = useState(
    user?.preferredStoreLocation || 'KwaZulu-Natal'
  );

  // Instant localStorage hydration so browser refresh NEVER loses linked cards
  const [loyaltyCards, setLoyaltyCards] = useState<Record<LoyaltyRetailerKey, boolean>>(() => {
    const cached = loadLocalLoyaltyWallet();
    return {
      ...cached.loyaltyCards,
      ...(user?.loyaltyCards || {}),
    };
  });

  const [loyaltyCardDetails, setLoyaltyCardDetails] = useState<
    Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>
  >(() => {
    const cached = loadLocalLoyaltyWallet();
    return {
      ...cached.loyaltyCardDetails,
      ...(user?.loyaltyCardDetails || {}),
    };
  });

  // Card Editor + Camera Scanner + One-Tap Barcode Sheet State
  const [editingCardKey, setEditingCardKey] = useState<LoyaltyRetailerKey | null>(null);
  const [barcodeSheetProgram, setBarcodeSheetProgram] = useState<LoyaltyProgramMeta | null>(null);
  const [credentialType, setCredentialType] = useState<'barcode' | 'sa_id'>('barcode');
  const [identifierInput, setIdentifierInput] = useState('');
  const [nicknameInput, setNicknameInput] = useState('');
  const [otpStepActive, setOtpStepActive] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpNotice, setOtpNotice] = useState('');
  const [cardError, setCardError] = useState('');
  const [isSavingCard, setIsSavingCard] = useState(false);
  const [isScanningBarcode, setIsScanningBarcode] = useState(false);
  const [scannerStatus, setScannerStatus] = useState('');
  const [isTillWalletOpen, setIsTillWalletOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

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
  const [monthlyBudgetZar, setMonthlyBudgetZar] = useState<number>(
    user?.preferences?.monthlyBudgetZar ?? 4500
  );
  const [minDropAlertPercent, setMinDropAlertPercent] = useState<number>(
    user?.preferences?.minDropAlertPercent ?? 10
  );
  const [householdSize, setHouseholdSize] = useState<number>(
    user?.preferences?.householdSize ?? 2
  );
  const [dietaryTags, setDietaryTags] = useState<string[]>(
    user?.preferences?.dietaryTags || []
  );

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [pushAlertsEnabled, setPushAlertsEnabled] = useState(true);
  const [isSendingTestNotif, setIsSendingTestNotif] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState('');
  const [isSyncingCart, setIsSyncingCart] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState('');

  // Pull cross-device Supabase wallet on mount / sign-in (Phone <-> PC sync)
  useEffect(() => {
    let mounted = true;
    hydrateWalletFromSupabase().then((cloudWallet) => {
      if (!mounted || !cloudWallet) return;
      const hasCloudCards = Object.values(cloudWallet.loyaltyCards).some(Boolean);
      if (hasCloudCards) {
        setLoyaltyCards(cloudWallet.loyaltyCards);
        setLoyaltyCardDetails(cloudWallet.loyaltyCardDetails);
        if (user) {
          onUpdateUser({
            ...user,
            loyaltyCards: cloudWallet.loyaltyCards,
            loyaltyCardDetails: cloudWallet.loyaltyCardDetails,
          });
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, [user?.email]);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || 'Member');
    setEmail(user.email || '');
    if (user.avatarUrl) setAvatarUrl(sanitizeSafeImageUrl(user.avatarUrl));
    if (user.preferredStoreLocation) setPreferredStoreLocation(user.preferredStoreLocation);
    if (user.loyaltyCards && Object.values(user.loyaltyCards).some(Boolean)) {
      setLoyaltyCards((prev) => ({ ...prev, ...user.loyaltyCards }));
    }
    if (user.loyaltyCardDetails && Object.keys(user.loyaltyCardDetails).length > 0) {
      setLoyaltyCardDetails((prev) => ({ ...prev, ...user.loyaltyCardDetails }));
    }
    if (user.preferences) {
      if (user.preferences.preferredStores) setPreferredStores(user.preferences.preferredStores);
      setNotifications(user.preferences.notifyPriceDrops);
      setShowSavingSpecials(user.preferences.prioritizeLoyaltySpecials);
      if (typeof user.preferences.monthlyBudgetZar === 'number') {
        setMonthlyBudgetZar(user.preferences.monthlyBudgetZar);
      }
      if (typeof user.preferences.minDropAlertPercent === 'number') {
        setMinDropAlertPercent(user.preferences.minDropAlertPercent);
      }
      if (typeof user.preferences.householdSize === 'number') {
        setHouseholdSize(user.preferences.householdSize);
      }
      if (Array.isArray(user.preferences.dietaryTags)) {
        setDietaryTags(user.preferences.dietaryTags);
      }
    }
  }, [user]);

  useEffect(() => {
    getNotificationStatus().then((status) => setPushAlertsEnabled(status.enabledByUser));
  }, []);

  // Keep screen awake when Till Barcode Wallet or Single Barcode Sheet is open
  useEffect(() => {
    let wakeLockSentinel: any = null;
    if ((isTillWalletOpen || barcodeSheetProgram) && 'wakeLock' in navigator) {
      (navigator as any).wakeLock
        .request('screen')
        .then((sentinel: any) => {
          wakeLockSentinel = sentinel;
        })
        .catch(() => {});
    }
    return () => {
      wakeLockSentinel?.release?.().catch(() => {});
    };
  }, [isTillWalletOpen, barcodeSheetProgram]);

  const stopCameraScanner = () => {
    if (scannerStreamRef.current) {
      scannerStreamRef.current.getTracks().forEach((track) => track.stop());
      scannerStreamRef.current = null;
    }
    setIsScanningBarcode(false);
    setScannerStatus('');
  };

  useEffect(() => () => stopCameraScanner(), []);

  const persistScannedOrTypedCard = async (rawDigits: string) => {
    if (!editingCardKey) return;
    const cleanDigits = rawDigits.replace(/[^0-9]/g, '');
    if (cleanDigits.length < 8 || cleanDigits.length > 24) {
      setCardError('Could not read a valid card barcode (8–24 digits). Hold the barcode steady or type the digits below.');
      return;
    }

    stopCameraScanner();
    setIsSavingCard(true);
    setCardError('');

    try {
      const record: LoyaltyCardRecord = {
        retailerKey: editingCardKey,
        credentialType: 'barcode',
        barcodeDigits: cleanDigits,
        maskedLast4: `•••• ${cleanDigits.slice(-4)}`,
        nickname: nicknameInput.trim() || undefined,
        verifiedAt: new Date().toISOString(),
      };

      const nextCards: Record<LoyaltyRetailerKey, boolean> = {
        ...loyaltyCards,
        [editingCardKey]: true,
      };
      const nextDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>> = {
        ...loyaltyCardDetails,
        [editingCardKey]: record,
      };

      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);

      const syncedCloud = await syncWalletToSupabase(nextCards, nextDetails);

      onUpdateUser({
        displayName,
        email,
        avatarUrl,
        loyaltyCards: nextCards,
        loyaltyCardDetails: nextDetails,
        preferences: buildCurrentPreferences(),
        preferredStoreLocation,
        isGuest: user?.isGuest,
      });

      triggerHaptic('success');
      setSuccessMsg(
        syncedCloud
          ? 'Barcode scanned & synced across your devices!'
          : 'Barcode scanned & saved to your Loyalty Wallet!'
      );
      closeLoyaltyCardEditor();
      setTimeout(() => setSuccessMsg(''), 4500);
    } catch (err: any) {
      setCardError(err.message || 'Could not save scanned card.');
    } finally {
      setIsSavingCard(false);
    }
  };

  const startCameraBarcodeScanner = async () => {
    setCardError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCardError('Camera access is blocked in this browser. Use "Scan Screenshot" or type the digits below.');
      return;
    }
    setScannerStatus('Starting camera...');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      scannerStreamRef.current = stream;
      setIsScanningBarcode(true);
      setScannerStatus('Hold card barcode steady inside the yellow box...');
      requestAnimationFrame(() => {
        if (scannerVideoRef.current) {
          scannerVideoRef.current.srcObject = stream;
          scannerVideoRef.current.play().catch(() => {});
        }
      });

      const scanLoop = async () => {
        if (!scannerStreamRef.current || !scannerVideoRef.current) return;
        try {
          if (scannerVideoRef.current.readyState >= 2) {
            const detectedDigits = await detectBarcodeFromSource(scannerVideoRef.current);
            if (detectedDigits) {
              setIdentifierInput(detectedDigits);
              await persistScannedOrTypedCard(detectedDigits);
              return;
            }
          }
        } catch {}
        if (scannerStreamRef.current) setTimeout(scanLoop, 250);
      };
      setTimeout(scanLoop, 350);
    } catch {
      stopCameraScanner();
      setCardError('Camera permission denied. Use "Scan Screenshot" or type the barcode digits below.');
    }
  };

  const handleScanBarcodeImageFile = async (file: File) => {
    setCardError('');
    setIsSavingCard(true);
    try {
      const detectedDigits = await detectBarcodeFromImageFile(file);
      if (!detectedDigits) {
        setCardError('No barcode found in that image. Make sure the barcode bars are clear and uncropped.');
        return;
      }
      setIdentifierInput(detectedDigits);
      await persistScannedOrTypedCard(detectedDigits);
    } catch {
      setCardError('Could not read barcode from image. Try another photo or type the digits below.');
    } finally {
      setIsSavingCard(false);
    }
  };

  const buildCurrentPreferences = () => ({
    preferredStores,
    notifyPriceDrops: notifications,
    prioritizeLoyaltySpecials: showSavingSpecials,
    monthlyBudgetZar,
    minDropAlertPercent,
    householdSize,
    dietaryTags,
  });

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSuccessMsg('Please select a valid JPG, PNG, or WebP image.');
      return;
    }
    setIsUploadingAvatar(true);
    try {
      const resizedWebpDataUrl = await processAvatarFileToCanvas(file, null);
      let persistedUrl = sanitizeSafeImageUrl(resizedWebpDataUrl);
      setAvatarUrl(persistedUrl);
      try {
        const res = await uploadUserAvatar(resizedWebpDataUrl, file.name);
        if (res?.avatarUrl) {
          persistedUrl = sanitizeSafeImageUrl(res.avatarUrl);
          setAvatarUrl(persistedUrl);
        }
      } catch {}
      onUpdateUser({
        displayName,
        email,
        avatarUrl: persistedUrl,
        loyaltyCards,
        loyaltyCardDetails,
        preferences: buildCurrentPreferences(),
        preferredStoreLocation,
        isGuest: user?.isGuest,
      });
      setSuccessMsg('Profile photo updated.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setSuccessMsg(err.message || 'Could not update profile photo.');
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openLoyaltyCardEditor = (key: LoyaltyRetailerKey) => {
    stopCameraScanner();
    const existing = loyaltyCardDetails[key];
    setEditingCardKey(key);
    setCredentialType(existing?.credentialType || 'barcode');
    setIdentifierInput(existing?.barcodeDigits || '');
    setNicknameInput(existing?.nickname || '');
    setOtpStepActive(false);
    setOtpInput('');
    setOtpNotice('');
    setCardError('');
  };

  const closeLoyaltyCardEditor = () => {
    stopCameraScanner();
    setEditingCardKey(null);
  };

  const handleSaveLoyaltyCardDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCardKey) return;
    const cleanDigits = identifierInput.replace(/[^0-9]/g, '');
    if (cleanDigits.length < 8 || cleanDigits.length > 24) {
      setCardError('Enter the 12–19 digit barcode number printed on your card or store app.');
      return;
    }
    if (credentialType === 'sa_id' && cleanDigits.length !== 10 && cleanDigits.length !== 13) {
      setCardError('Enter a valid 10-digit SA cellphone number or 13-digit SA ID.');
      return;
    }

    stopCameraScanner();
    setIsSavingCard(true);
    setCardError('');

    try {
      const record: LoyaltyCardRecord = {
        retailerKey: editingCardKey,
        credentialType,
        barcodeDigits: credentialType === 'barcode' ? cleanDigits : undefined,
        maskedLast4: `•••• ${cleanDigits.slice(-4)}`,
        nickname: nicknameInput.trim() || undefined,
        verifiedAt: new Date().toISOString(),
      };

      const nextCards: Record<LoyaltyRetailerKey, boolean> = {
        ...loyaltyCards,
        [editingCardKey]: true,
      };
      const nextDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>> = {
        ...loyaltyCardDetails,
        [editingCardKey]: record,
      };

      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);

      // Persist immediately to localStorage + sync to Supabase account across Phone & PC
      const syncedCloud = await syncWalletToSupabase(nextCards, nextDetails);

      onUpdateUser({
        displayName,
        email,
        avatarUrl,
        loyaltyCards: nextCards,
        loyaltyCardDetails: nextDetails,
        preferences: buildCurrentPreferences(),
        preferredStoreLocation,
        isGuest: user?.isGuest,
      });

      triggerHaptic('success');
      setSuccessMsg(
        syncedCloud
          ? 'Card saved and synced across your devices.'
          : 'Card saved to your device.'
      );
      closeLoyaltyCardEditor();
      setTimeout(() => setSuccessMsg(''), 4500);
    } catch (err: any) {
      setCardError(err.message || 'Could not save card.');
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleUnlinkLoyaltyCard = async (key: LoyaltyRetailerKey) => {
    setIsSavingCard(true);
    try {
      const nextCards: Record<LoyaltyRetailerKey, boolean> = {
        ...loyaltyCards,
        [key]: false,
      };
      const nextDetails = { ...loyaltyCardDetails };
      delete nextDetails[key];

      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);
      await syncWalletToSupabase(nextCards, nextDetails);

      onUpdateUser({
        displayName,
        email,
        avatarUrl,
        loyaltyCards: nextCards,
        loyaltyCardDetails: nextDetails,
        preferences: buildCurrentPreferences(),
        preferredStoreLocation,
        isGuest: user?.isGuest,
      });
      closeLoyaltyCardEditor();
      setSuccessMsg('Loyalty card unlinked.');
      setTimeout(() => setSuccessMsg(''), 3500);
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');
    setIsSavingProfile(true);
    const nextPreferences = buildCurrentPreferences();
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

    await syncWalletToSupabase(loyaltyCards, loyaltyCardDetails);

    if (!user || user.isGuest) {
      onUpdateUser(updatedProfile);
      setIsSavingProfile(false);
      triggerHaptic('light');
      setSuccessMsg('Settings saved on this device.');
      setTimeout(() => setSuccessMsg(''), 4000);
      return;
    }

    try {
      const backendProfile = await updateUserProfile({
        displayName: updatedProfile.displayName,
        email: updatedProfile.email,
        avatarUrl: updatedProfile.avatarUrl,
        loyaltyCards: updatedProfile.loyaltyCards,
        preferences: nextPreferences,
        preferredStoreLocation: updatedProfile.preferredStoreLocation,
      });
      onUpdateUser({
        displayName: backendProfile.displayName || updatedProfile.displayName,
        email: backendProfile.email || updatedProfile.email,
        avatarUrl: backendProfile.avatarUrl || updatedProfile.avatarUrl,
        loyaltyCards: updatedProfile.loyaltyCards,
        loyaltyCardDetails: updatedProfile.loyaltyCardDetails,
        preferences: backendProfile.preferences || nextPreferences,
        preferredStoreLocation:
          backendProfile.preferredStoreLocation || updatedProfile.preferredStoreLocation,
      });
      triggerHaptic('success');
      setSuccessMsg('Settings saved and synced across devices.');
    } catch {
      onUpdateUser(updatedProfile);
      setSuccessMsg('Settings saved.');
    } finally {
      setIsSavingProfile(false);
      setTimeout(() => setSuccessMsg(''), 4000);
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
          ? 'Test alert sent. Check your notifications.'
          : `Alert preview (${minDropAlertPercent}%+ drop): Clover Full Cream Milk 2L is R33.99 at Shoprite.`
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
      await syncWalletToSupabase(loyaltyCards, loyaltyCardDetails);
      await onManualSyncCart();
      setSyncFeedback('Basket and loyalty cards synced across devices.');
    } catch (err: any) {
      setSyncFeedback('Sync error: ' + (err.message || 'Could not reach server'));
    } finally {
      setIsSyncingCart(false);
      setTimeout(() => setSyncFeedback(''), 4000);
    }
  };

  const handleResetApp = () => {
    if (
      confirm(
        'Clear your cached products, current basket, and reset local settings?'
      )
    ) {
      localStorage.removeItem('sa_price_compare_products');
      localStorage.removeItem('sa_price_compare_basket');
      onClearBasket();
      window.location.reload();
    }
  };

  const verifiedProgramsWithBarcodes = LOYALTY_PROGRAMS.filter(
    (p) => loyaltyCards[p.key] && loyaltyCardDetails[p.key]
  );
  const linkedCardsCount = Object.values(loyaltyCards).filter(Boolean).length;
  const formattedBudget = monthlyBudgetZar.toLocaleString('en-ZA').replace(/,/g, ' ');
  const activeEditingProgram = editingCardKey
    ? LOYALTY_PROGRAMS.find((p) => p.key === editingCardKey) || null
    : null;

  return (
    <div id="settings-view" className="w-full space-y-5">
      {/* 1. Compact Profile Header Card with emerald Synced dot & 3-stat strip */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              <SafeAvatar
                src={avatarUrl}
                alt={displayName}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-muted)] object-cover"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingAvatar}
                className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#111827] dark:bg-white text-white dark:text-[#0D0F12] border-2 border-[var(--surface-elevated)] flex items-center justify-center hover:opacity-90 cursor-pointer transition-opacity"
                aria-label="Upload profile photo"
              >
                {isUploadingAvatar ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Camera className="w-3 h-3" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] font-display truncate tracking-tight">
                  {displayName || 'Shopper'}
                </h2>
                {user && !user.isGuest ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#059669] dark:text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#059669] dark:bg-emerald-400" />
                    <span>Synced</span>
                  </span>
                ) : (
                  <Link
                    to="/auth"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669] dark:text-emerald-400 hover:underline"
                  >
                    Sign in to sync →
                  </Link>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{email}</p>
            </div>
          </div>

          {user && !user.isGuest && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[36px] rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer transition-colors shrink-0 self-start sm:self-center"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          )}
        </div>

        {/* Clean 3-Stat Strip with Hairline Dividers */}
        <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--surface)]/60">
          <button
            type="button"
            onClick={() => setActiveSection('loyalty')}
            className="px-3 sm:px-5 py-3 text-left hover:bg-[var(--surface-muted)]/60 transition-colors cursor-pointer min-w-0"
          >
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums truncate">
              {linkedCardsCount} of {LOYALTY_PROGRAMS.length}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">Cards Linked</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('budget')}
            className="px-3 sm:px-5 py-3 text-left hover:bg-[var(--surface-muted)]/60 transition-colors cursor-pointer min-w-0"
          >
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums truncate">
              R{formattedBudget}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">Monthly Budget</p>
          </button>

          <button
            type="button"
            onClick={onOpenFulfillmentModal}
            className="px-3 sm:px-5 py-3 text-left hover:bg-[var(--surface-muted)]/60 transition-colors cursor-pointer min-w-0"
          >
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
              {fulfillmentSettings.suburb || preferredStoreLocation}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {fulfillmentSettings.mode === 'deliveryApp' ? 'Delivery Apps' : 'In-Store Shelf'}
            </p>
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-semibold text-[#059669] dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 2. Responsive Layout: Mobile horizontal pills + Desktop 2-column sidebar */}
      <div className="lg:grid lg:grid-cols-[224px_1fr] lg:gap-6 items-start space-y-4 lg:space-y-0">
        {/* Mobile Pill Strip */}
        <nav
          aria-label="Settings sections"
          className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        >
          {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[36px] px-3.5 rounded-full text-xs whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#111827] dark:bg-white text-white dark:text-[#0D0F12] font-semibold'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsHelpOpen(true)}
            className="min-h-[36px] px-3.5 rounded-full text-xs whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]"
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>Help &amp; Support</span>
          </button>
        </nav>

        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:block sticky top-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2 space-y-1">
          <nav aria-label="Settings sections" className="space-y-0.5">
            {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveSection(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                    isActive
                      ? 'bg-[var(--surface-muted)] text-[var(--text-primary)] font-bold'
                      : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--surface-muted)]/60 hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>
          <div className="pt-2 mt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="w-full px-3 py-2.5 rounded-xl text-xs flex items-center gap-2.5 text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] font-medium transition-colors cursor-pointer text-left"
            >
              <LifeBuoy className="w-4 h-4 shrink-0" />
              <span>Help &amp; Support</span>
            </button>
          </div>
        </aside>

        {/* Main Active Panel */}
        <form onSubmit={handleSave} className="space-y-5 min-w-0">
          {activeSection === 'loyalty' && (
            <LoyaltyWalletSection
              loyaltyCards={loyaltyCards}
              loyaltyCardDetails={loyaltyCardDetails}
              products={products}
              isCloudSynced={Boolean(isSupabaseConfigured && user && !user.isGuest)}
              onEditCard={openLoyaltyCardEditor}
              onOpenBarcodeSheet={(prog) => setBarcodeSheetProgram(prog)}
              onOpenTillWallet={() => setIsTillWalletOpen(true)}
            />
          )}

          {activeSection === 'budget' && (
            <BudgetDietSection
              monthlyBudgetZar={monthlyBudgetZar}
              setMonthlyBudgetZar={setMonthlyBudgetZar}
              householdSize={householdSize}
              setHouseholdSize={setHouseholdSize}
              dietaryTags={dietaryTags}
              onToggleDietaryTag={(id) =>
                setDietaryTags((prev) =>
                  prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
                )
              }
              showSavingSpecials={showSavingSpecials}
              setShowSavingSpecials={setShowSavingSpecials}
            />
          )}

          {activeSection === 'location' && (
            <LocationPricingSection
              fulfillmentSettings={fulfillmentSettings}
              preferredStoreLocation={preferredStoreLocation}
              setPreferredStoreLocation={setPreferredStoreLocation}
              preferredStores={preferredStores}
              onToggleStore={(store) =>
                setPreferredStores((prev) => ({ ...prev, [store]: !prev[store] }))
              }
              onOpenFulfillmentModal={onOpenFulfillmentModal}
              onOpenNearbyStoresModal={onOpenNearbyStoresModal}
            />
          )}

          {activeSection === 'alerts' && (
            <AlertsPrivacySection
              notifications={notifications}
              setNotifications={setNotifications}
              pushAlertsEnabled={pushAlertsEnabled}
              onTogglePushAlerts={async (enabled) => {
                setPushAlertsEnabled(enabled);
                setNotificationPreference(enabled);
                if (enabled) await requestNotificationPermission();
              }}
              minDropAlertPercent={minDropAlertPercent}
              setMinDropAlertPercent={setMinDropAlertPercent}
              isSendingTestNotif={isSendingTestNotif}
              notifFeedback={notifFeedback}
              onTestNotification={handleTestNotification}
              isSyncingCart={isSyncingCart}
              syncFeedback={syncFeedback}
              onTriggerManualSync={onManualSyncCart ? handleTriggerManualSync : undefined}
              onResetApp={handleResetApp}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileSection
              user={user}
              displayName={displayName}
              setDisplayName={setDisplayName}
              email={email}
              setEmail={setEmail}
              avatarUrl={avatarUrl}
              isUploadingAvatar={isUploadingAvatar}
              fileInputRef={fileInputRef}
              onAvatarChange={handleAvatarFileChange}
              theme={theme}
              onChangeTheme={setTheme}
              onLogout={onLogout}
              onRequestDetailChange={() => setIsHelpOpen(true)}
            />
          )}

          {activeSection !== 'loyalty' && (
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="ux-btn-accent w-full sm:w-auto min-h-[42px] px-6 text-xs cursor-pointer disabled:opacity-60"
              >
                {isSavingProfile ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Save Changes</span>
              </button>
            </div>
          )}
        </form>
      </div>

      <LoyaltyCardModal
        program={activeEditingProgram}
        existingRecord={editingCardKey ? loyaltyCardDetails[editingCardKey] : undefined}
        isLinked={editingCardKey ? Boolean(loyaltyCards[editingCardKey]) : false}
        credentialType={credentialType}
        setCredentialType={setCredentialType}
        identifierInput={identifierInput}
        setIdentifierInput={setIdentifierInput}
        nicknameInput={nicknameInput}
        setNicknameInput={setNicknameInput}
        otpStepActive={otpStepActive}
        setOtpStepActive={setOtpStepActive}
        otpInput={otpInput}
        setOtpInput={setOtpInput}
        otpNotice={otpNotice}
        cardError={cardError}
        isSavingCard={isSavingCard}
        isScanningBarcode={isScanningBarcode}
        scannerStatus={scannerStatus}
        scannerVideoRef={scannerVideoRef}
        onStartCameraScan={startCameraBarcodeScanner}
        onScanImageFile={handleScanBarcodeImageFile}
        onStopCameraScan={stopCameraScanner}
        onSubmitLink={handleSaveLoyaltyCardDirect}
        onConfirmOtp={handleSaveLoyaltyCardDirect}
        onUnlink={handleUnlinkLoyaltyCard}
        onClose={closeLoyaltyCardEditor}
      />

      <SingleBarcodeSheet
        program={barcodeSheetProgram}
        record={barcodeSheetProgram ? loyaltyCardDetails[barcodeSheetProgram.key] : undefined}
        onClose={() => setBarcodeSheetProgram(null)}
      />

      <TillWalletModal
        open={isTillWalletOpen}
        onClose={() => setIsTillWalletOpen(false)}
        programs={verifiedProgramsWithBarcodes}
        loyaltyCardDetails={loyaltyCardDetails}
      />

      <HelpSupportModal
        open={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        defaultEmail={user?.email || ''}
        defaultName={user?.displayName || ''}
        defaultCategory="personal_details"
        isSignedIn={Boolean(user && !user.isGuest)}
      />
    </div>
  );
}

