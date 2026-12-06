import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  MapPin,
  CreditCard,
  Sliders,
  Bell,
  Save,
  Check,
  Loader2,
} from 'lucide-react';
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
  submitLoyaltyCardForOtp,
  verifyLoyaltyCardOtp,
  sendBackendTestAlert,
} from '../lib/api';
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
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'location', label: 'Location & Pricing', icon: MapPin },
  { id: 'loyalty', label: 'Loyalty Wallet', icon: CreditCard },
  { id: 'budget', label: 'Budget & Diet', icon: Sliders },
  { id: 'alerts', label: 'Alerts & Privacy', icon: Bell },
];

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
  const { theme, setTheme } = useTheme();
  const [activeSection, setActiveSection] = useState<SettingsTabId>('profile');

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

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || 'Member');
    setEmail(user.email || '');
    if (user.avatarUrl) setAvatarUrl(sanitizeSafeImageUrl(user.avatarUrl));
    if (user.preferredStoreLocation) setPreferredStoreLocation(user.preferredStoreLocation);
    if (user.loyaltyCards) setLoyaltyCards((prev) => ({ ...prev, ...user.loyaltyCards }));
    if (user.loyaltyCardDetails) setLoyaltyCardDetails(user.loyaltyCardDetails);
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

  const startCameraBarcodeScanner = async () => {
    setCardError('');
    setScannerStatus('Starting camera...');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCardError('Camera access is not available here. Enter the digits below.');
      setScannerStatus('');
      return;
    }
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      setCardError('Auto-scan is not supported on this browser. Enter your card digits below.');
      setScannerStatus('');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      scannerStreamRef.current = stream;
      setIsScanningBarcode(true);
      setScannerStatus('Point camera at your loyalty card barcode...');
      requestAnimationFrame(() => {
        if (scannerVideoRef.current) {
          scannerVideoRef.current.srcObject = stream;
          scannerVideoRef.current.play().catch(() => {});
        }
      });

      const detector = new BarcodeDetectorCtor({
        formats: ['ean_13', 'code_128', 'ean_8', 'upc_a', 'itf'],
      });
      const scanLoop = async () => {
        if (!scannerStreamRef.current || !scannerVideoRef.current) return;
        try {
          if (scannerVideoRef.current.readyState >= 2) {
            const barcodes = await detector.detect(scannerVideoRef.current);
            if (barcodes?.length > 0) {
              const rawDigits = String(barcodes[0].rawValue || '').replace(/[^0-9]/g, '');
              if (rawDigits.length >= 10) {
                triggerHaptic('success');
                setIdentifierInput(rawDigits);
                stopCameraScanner();
                return;
              }
            }
          }
        } catch {}
        if (scannerStreamRef.current) setTimeout(scanLoop, 350);
      };
      setTimeout(scanLoop, 400);
    } catch {
      stopCameraScanner();
      setCardError('Camera permission denied. Enter your card digits manually.');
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
    setIdentifierInput('');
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

  const handleInitiateLoyaltyLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCardKey) return;
    const cleanDigits = identifierInput.replace(/[^0-9]/g, '');
    if (cleanDigits.length < 10) {
      setCardError('Enter a valid 13/16-digit card barcode, 10-digit SA mobile, or 13-digit SA ID.');
      return;
    }
    stopCameraScanner();
    setIsSavingCard(true);
    setCardError('');
    setOtpNotice('');
    try {
      const targetEmail = (email || user?.email || '').trim();
      const res = await submitLoyaltyCardForOtp({
        retailerKey: editingCardKey,
        rawIdentifier: cleanDigits,
        credentialType,
        nickname: nicknameInput.trim(),
        action: 'link',
        userEmail: targetEmail,
        userDisplayName: displayName,
      });
      setOtpStepActive(true);
      setOtpNotice(
        res?.emailNotification?.previewMessage ||
          `A 6-digit verification code was sent to ${targetEmail}.`
      );
    } catch (err: any) {
      setCardError(err.message || 'Could not validate card number.');
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleConfirmLoyaltyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCardKey) return;
    const cleanOtp = otpInput.replace(/[^0-9]/g, '');
    if (cleanOtp.length !== 6) {
      setCardError('Enter the 6-digit verification code.');
      return;
    }
    setIsSavingCard(true);
    setCardError('');
    try {
      const res = await verifyLoyaltyCardOtp(editingCardKey, cleanOtp);
      const nextCards: Record<LoyaltyRetailerKey, boolean> = {
        ...loyaltyCards,
        ...(res?.loyaltyCards || { [editingCardKey]: true }),
      };
      const nextDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>> = {
        ...loyaltyCardDetails,
        ...(res?.loyaltyCardDetails || {}),
      };
      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);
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
      setSuccessMsg('Loyalty card verified. Member prices are now active.');
      closeLoyaltyCardEditor();
      setOtpStepActive(false);
      setTimeout(() => setSuccessMsg(''), 4500);
    } catch (err: any) {
      setCardError(err.message || 'Verification failed. Check your 6-digit code.');
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleUnlinkLoyaltyCard = async (key: LoyaltyRetailerKey) => {
    setIsSavingCard(true);
    try {
      const res = await submitLoyaltyCardForOtp({ retailerKey: key, action: 'unlink' });
      const nextCards: Record<LoyaltyRetailerKey, boolean> = {
        ...loyaltyCards,
        ...(res?.loyaltyCards || { [key]: false }),
      };
      const nextDetails = { ...loyaltyCardDetails };
      delete nextDetails[key];
      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);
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

    if (!user || user.isGuest) {
      onUpdateUser(updatedProfile);
      setIsSavingProfile(false);
      triggerHaptic('light');
      setSuccessMsg('Settings applied for this session.');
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
        loyaltyCards: backendProfile.loyaltyCards || updatedProfile.loyaltyCards,
        loyaltyCardDetails: backendProfile.loyaltyCardDetails || updatedProfile.loyaltyCardDetails,
        preferences: backendProfile.preferences || nextPreferences,
        preferredStoreLocation:
          backendProfile.preferredStoreLocation || updatedProfile.preferredStoreLocation,
      });
      triggerHaptic('success');
      setSuccessMsg('Settings saved and synced.');
    } catch {
      onUpdateUser(updatedProfile);
      setSuccessMsg('Settings saved for this session.');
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
      await onManualSyncCart();
      setSyncFeedback('Basket and loyalty settings synced.');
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
  const activeEditingProgram = editingCardKey
    ? LOYALTY_PROGRAMS.find((p) => p.key === editingCardKey) || null
    : null;

  return (
    <div id="settings-view" className="max-w-3xl mx-auto space-y-5">
      <div className="pb-3 border-b border-[var(--border-subtle)]">
        <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-display tracking-tight">
          Account &amp; Settings
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Manage your profile, shopping area, loyalty cards, budget, and alerts.
        </p>
      </div>

      {/* Segmented Navigation Strip (5 Clean Sections) */}
      <nav
        aria-label="Settings sections"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
      >
        {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-slate-950 dark:bg-[#FFE600] text-[#FFE600] dark:text-slate-950 border-slate-950 dark:border-[#FFE600]'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {successMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5">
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

        {activeSection === 'loyalty' && (
          <LoyaltyWalletSection
            loyaltyCards={loyaltyCards}
            loyaltyCardDetails={loyaltyCardDetails}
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

        {/* Primary Yellow CTA (Reserved for primary actions) */}
        {activeSection !== 'loyalty' && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] text-slate-950 font-bold text-xs border border-amber-300 inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
            >
              {isSavingProfile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Apply Settings</span>
            </button>
          </div>
        )}
      </form>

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
        onStopCameraScan={stopCameraScanner}
        onSubmitLink={handleInitiateLoyaltyLink}
        onConfirmOtp={handleConfirmLoyaltyOtp}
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
    </div>
  );
}
