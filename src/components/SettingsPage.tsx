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
  KeyRound,
  ScanBarcode,
  Wallet,
  Utensils,
  Sun,
  CheckCircle2,
  Mail,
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
  submitLoyaltyCardForOtp,
  verifyLoyaltyCardOtp,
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
import { StoreBrandLogo, LoyaltyCardMiniArt } from './ui/RetailerLogos';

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
  storeName: string;
  label: string;
  placeholder: string;
  digitHint: string;
}> = [
  {
    key: 'checkers',
    storeId: 'checkers',
    storeName: 'Checkers',
    label: 'Xtra Savings',
    placeholder: 'e.g. 6009612345678',
    digitHint: '13-digit SA barcode (starts with 600)',
  },
  {
    key: 'pnp',
    storeId: 'pnp',
    storeName: 'Pick n Pay',
    label: 'Smart Shopper',
    placeholder: 'e.g. 6001012345678',
    digitHint: '13-digit barcode (600...) or 16-digit card',
  },
  {
    key: 'woolworths',
    storeId: 'woolworths',
    storeName: 'Woolworths',
    label: 'WRewards',
    placeholder: 'e.g. 6001512345678',
    digitHint: '13-digit WRewards barcode or 16-digit card',
  },
  {
    key: 'shoprite',
    storeId: 'shoprite',
    storeName: 'Shoprite',
    label: 'Xtra Savings',
    placeholder: 'e.g. 6009812345678',
    digitHint: '13-digit SA barcode (600...) or 10-digit SA mobile',
  },
  {
    key: 'spar',
    storeId: 'spar',
    storeName: 'SPAR',
    label: 'SPAR Rewards',
    placeholder: 'e.g. 0821234567 or 6009...',
    digitHint: '10-digit SA mobile number or 13-digit barcode',
  },
  {
    key: 'foodlovers',
    storeId: 'foodlovers',
    storeName: "Food Lover's",
    label: 'Fresh Society',
    placeholder: 'e.g. 0721234567 or 600...',
    digitHint: '10-digit SA mobile or 13-digit Fresh Society barcode',
  },
  {
    key: 'boxer',
    storeId: 'boxer',
    storeName: 'Boxer',
    label: 'Boxer Rewards',
    placeholder: 'e.g. 0611234567 or 600...',
    digitHint: '10-digit SA mobile or 13-digit Boxer barcode',
  },
];

const STORE_DISPLAY_NAMES: Record<StoreId, string> = {
  woolworths: 'Woolworths',
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  foodlovers: "Food Lover's",
  boxer: 'Boxer',
  spar: 'SPAR',
};

const DIETARY_OPTIONS = [
  { id: 'halal', label: 'Halal' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'gluten-free', label: 'Gluten-Free' },
  { id: 'diabetic-friendly', label: 'Diabetic-Friendly' },
  { id: 'dairy-free', label: 'Dairy-Free' },
];

const DEFAULT_GUEST_AVATAR = 'https://api.dicebear.com/7.x/pixel-art/svg?seed=chuse-member';

/**
 * CodeQL-safe URL sanitizer: permits https: URLs and same-origin /uploads/ paths.
 */
function sanitizeSafeImageUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return DEFAULT_GUEST_AVATAR;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/uploads/avatars/') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // Fall through to safe default
  }
  return DEFAULT_GUEST_AVATAR;
}

function LoyaltyBarcodePreview({
  code,
  large = false,
}: {
  code: string;
  large?: boolean;
}) {
  const digits = code.replace(/[^0-9]/g, '') || '6001234567890';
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
        className={large ? 'w-full max-w-[320px] h-20' : 'w-full max-w-[260px] h-14'}
        role="img"
        aria-label="Verified loyalty till barcode"
      >
        <rect x="0" y="0" width={totalWidth} height="56" fill="#ffffff" />
        {bars.map((b, idx) => (
          <rect key={idx} x={b.x} y="4" width={b.w} height="48" fill="#0f172a" />
        ))}
      </svg>
      <span
        className={`font-mono font-bold tracking-[0.2em] text-slate-900 ${
          large ? 'text-sm' : 'text-xs'
        }`}
      >
        {digits.replace(/(.{4})/g, '$1 ').trim()}
      </span>
    </div>
  );
}

/**
 * Crops & draws the selected image onto a 256x256 <canvas> and returns both the
 * rendered canvas (for instant zero-XSS preview) and the WebP data URL for server upload.
 */
async function processAvatarFileToCanvas(
  file: File,
  targetCanvas: HTMLCanvasElement | null
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = targetCanvas || document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/webp', 0.86));
      };
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
  const avatarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const scannerStreamRef = useRef<MediaStream | null>(null);

  const [displayName, setDisplayName] = useState(user?.displayName || 'Guest User');
  const [email, setEmail] = useState(user?.email || 'guest@chuse.co.za');
  const [avatarUrl, setAvatarUrl] = useState(() => sanitizeSafeImageUrl(user?.avatarUrl));
  const [hasCanvasPreview, setHasCanvasPreview] = useState(false);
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

  // 2-Step Verification & Camera Scanner Modal State
  const [editingCardKey, setEditingCardKey] = useState<LoyaltyRetailerKey | null>(null);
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

  // Full-Screen Till Wallet Modal State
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

  // Budget, Alert Threshold, Household & Dietary Defaults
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
      if (user.avatarUrl && !hasCanvasPreview) {
        setAvatarUrl(sanitizeSafeImageUrl(user.avatarUrl));
      }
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
    }
  }, [user, hasCanvasPreview]);

  useEffect(() => {
    getNotificationStatus().then(status => {
      setPushAlertsEnabled(status.enabledByUser);
    });
  }, []);

  // Keep screen awake when Till Barcode Wallet is open at checkout
  useEffect(() => {
    let wakeLockSentinel: any = null;
    if (isTillWalletOpen && 'wakeLock' in navigator) {
      (navigator as any).wakeLock
        .request('screen')
        .then((sentinel: any) => {
          wakeLockSentinel = sentinel;
        })
        .catch(() => {});
    }
    return () => {
      if (wakeLockSentinel) {
        wakeLockSentinel.release().catch(() => {});
      }
    };
  }, [isTillWalletOpen]);

  const stopCameraScanner = () => {
    if (scannerStreamRef.current) {
      scannerStreamRef.current.getTracks().forEach(track => track.stop());
      scannerStreamRef.current = null;
    }
    setIsScanningBarcode(false);
    setScannerStatus('');
  };

  useEffect(() => {
    return () => {
      stopCameraScanner();
    };
  }, []);

  const startCameraBarcodeScanner = async () => {
    setCardError('');
    setScannerStatus('Starting camera...');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCardError('Camera access is not supported in this browser. Type the digits below.');
      setScannerStatus('');
      return;
    }

    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      setCardError(
        'Live barcode auto-scan is not supported on this browser—enter your card digits below.'
      );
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
            if (barcodes && barcodes.length > 0) {
              const rawDigits = String(barcodes[0].rawValue || '').replace(/[^0-9]/g, '');
              if (rawDigits.length >= 10) {
                setIdentifierInput(rawDigits);
                stopCameraScanner();
                return;
              }
            }
          }
        } catch {
          // Ignore single frame decode error
        }
        if (scannerStreamRef.current) {
          setTimeout(scanLoop, 350);
        }
      };

      setTimeout(scanLoop, 400);
    } catch {
      stopCameraScanner();
      setCardError('Camera permission denied or unavailable. Enter your card digits manually.');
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
      // Draw selected image immediately onto the avatar <canvas> so user sees their real photo
      setHasCanvasPreview(true);
      const resizedWebpDataUrl = await processAvatarFileToCanvas(
        file,
        avatarCanvasRef.current
      );

      let persistedUrl = avatarUrl;
      try {
        const res = await uploadUserAvatar(resizedWebpDataUrl, file.name);
        if (res?.avatarUrl) {
          persistedUrl = sanitizeSafeImageUrl(res.avatarUrl);
          setAvatarUrl(persistedUrl);
        }
      } catch (err) {
        console.warn('Avatar backend upload note:', err);
      }

      const updated: UserProfile = {
        displayName,
        email,
        avatarUrl: persistedUrl,
        loyaltyCards,
        loyaltyCardDetails,
        preferences: buildCurrentPreferences(),
        preferredStoreLocation,
        isGuest: user?.isGuest,
      };
      onUpdateUser(updated);
      setSuccessMsg('Profile photo updated!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setHasCanvasPreview(false);
      setSuccessMsg(err.message || 'Failed to process profile image.');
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

  // Step 1: Validate SA barcode / ID checksum & send 6-digit OTP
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

  // Step 2: Confirm 6-digit OTP to activate verified member discounts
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

      const updated: UserProfile = {
        displayName,
        email,
        avatarUrl,
        loyaltyCards: nextCards,
        loyaltyCardDetails: nextDetails,
        preferences: buildCurrentPreferences(),
        preferredStoreLocation,
        isGuest: user?.isGuest,
      };
      onUpdateUser(updated);

      setSuccessMsg('Loyalty card verified & member discounts unlocked!');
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
      const res = await submitLoyaltyCardForOtp({
        retailerKey: key,
        action: 'unlink',
      });

      const nextCards: Record<LoyaltyRetailerKey, boolean> = {
        ...loyaltyCards,
        ...(res?.loyaltyCards || { [key]: false }),
      };
      const nextDetails = { ...loyaltyCardDetails };
      delete nextDetails[key];

      setLoyaltyCards(nextCards);
      setLoyaltyCardDetails(nextDetails);

      const updated: UserProfile = {
        displayName,
        email,
        avatarUrl,
        loyaltyCards: nextCards,
        loyaltyCardDetails: nextDetails,
        preferences: buildCurrentPreferences(),
        preferredStoreLocation,
        isGuest: user?.isGuest,
      };
      onUpdateUser(updated);

      closeLoyaltyCardEditor();
      setSuccessMsg('Loyalty card unlinked.');
      setTimeout(() => setSuccessMsg(''), 3500);
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleToggleDietaryTag = (tagId: string) => {
    setDietaryTags(prev =>
      prev.includes(tagId) ? prev.filter(t => t !== tagId) : [...prev, tagId]
    );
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
          : `Alert preview (≥${minDropAlertPercent}% drop): Clover Full Cream Milk 2L dropped to R33.99 at Shoprite!`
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
      setSyncFeedback('Basket & verified loyalty preferences synchronized with cloud!');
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
      setSuccessMsg('Preferences saved for this session!');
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

      const mergedProfile: UserProfile = {
        displayName: backendProfile.displayName || updatedProfile.displayName,
        email: backendProfile.email || updatedProfile.email,
        avatarUrl: sanitizeSafeImageUrl(backendProfile.avatarUrl || updatedProfile.avatarUrl),
        loyaltyCards: backendProfile.loyaltyCards || updatedProfile.loyaltyCards,
        loyaltyCardDetails: backendProfile.loyaltyCardDetails || updatedProfile.loyaltyCardDetails,
        preferences: backendProfile.preferences || nextPreferences,
        preferredStoreLocation:
          backendProfile.preferredStoreLocation || updatedProfile.preferredStoreLocation,
      };

      onUpdateUser(mergedProfile);
      setSuccessMsg('All account, budget & loyalty settings synced to cloud!');
    } catch (error) {
      console.warn('Backend profile update failed, saving preferences in session:', error);
      onUpdateUser(updatedProfile);
      setSuccessMsg('Preferences saved for this session.');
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
  const verifiedProgramsWithBarcodes = LOYALTY_PROGRAMS.filter(
    p => loyaltyCards[p.key] && loyaltyCardDetails[p.key]
  );
  const activeEditingProgram = editingCardKey
    ? LOYALTY_PROGRAMS.find(p => p.key === editingCardKey) || null
    : null;
  const activeExistingRecord = editingCardKey ? loyaltyCardDetails[editingCardKey] : undefined;
  const safeAvatarSrc = sanitizeSafeImageUrl(avatarUrl);

  return (
    <div id="settings-view" className="max-w-3xl mx-auto space-y-7">
      {/* Settings Header (Clean single header without duplicate Sign out button) */}
      <div className="pb-5 border-b border-slate-200">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-950 font-display tracking-tight">
          Account & Preferences
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Manage delivery region, verified loyalty cards, monthly budget, dietary defaults, and cloud sync
        </p>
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
        <div className="md:col-span-1 bg-white border border-slate-200 rounded-2xl p-5 space-y-5 flex flex-col items-center text-center shadow-2xs">
          <div className="relative group">
            <canvas
              ref={avatarCanvasRef}
              width={256}
              height={256}
              aria-label="Uploaded profile picture"
              className={`w-24 h-24 rounded-full border-2 border-slate-200 object-cover bg-slate-50 shadow-xs ${
                hasCanvasPreview ? 'block' : 'hidden'
              }`}
            />
            {!hasCanvasPreview && (
              <img
                src={safeAvatarSrc}
                alt="Account avatar"
                className="w-24 h-24 rounded-full border-2 border-slate-200 object-cover bg-slate-50 shadow-xs"
              />
            )}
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
            <span>{isUploadingAvatar ? 'Uploading photo...' : 'Upload profile photo'}</span>
          </button>

          <div className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-2 text-left text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Verified cards</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {activeLoyaltyCount} / {LOYALTY_PROGRAMS.length} active
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
              <span className="text-slate-500">Monthly budget</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                R{monthlyBudgetZar.toLocaleString('en-ZA')}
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

          {/* Single Sign Out / Sign In action right under the profile details */}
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
                Sync baskets, lists, and verified loyalty cards across devices.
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
          <form onSubmit={handleSave} className="space-y-5">
            {/* 1. Location & Delivery Mode */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 font-sans shadow-2xs">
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

            {/* 2. Verified Loyalty Card Wallet with Real Card Artwork */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 font-sans shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                      Verified loyalty cards
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Scan or enter your SA retail card barcode or SA ID and verify via 6-digit email OTP.
                    </p>
                  </div>
                </div>

                {activeLoyaltyCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsTillWalletOpen(true)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-[#FFE600] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-[0.98]"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Till Barcode Wallet ({activeLoyaltyCount})</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {LOYALTY_PROGRAMS.map(({ key, storeName, label }) => {
                  const verified = Boolean(loyaltyCards[key]);
                  const record = loyaltyCardDetails[key];

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openLoyaltyCardEditor(key)}
                      className={`w-full min-h-[66px] flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all active:scale-[0.99] cursor-pointer ${
                        verified
                          ? 'bg-emerald-50/65 border-emerald-300 text-slate-950 shadow-2xs'
                          : 'bg-slate-50/80 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <LoyaltyCardMiniArt retailerKey={key} verified={verified} />
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-slate-950 truncate">
                            {storeName} · {label}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {record?.maskedLast4
                              ? `${record.maskedLast4}${
                                  record.nickname ? ` · ${record.nickname}` : ''
                                }`
                              : verified
                                ? 'Verified member card'
                                : 'Tap to scan or link'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {record?.barcodeDigits ? (
                          <span
                            title="View till barcode"
                            className="w-7 h-7 rounded-lg bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center ${
                              verified
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white border-slate-200 text-slate-400'
                            }`}
                          >
                            {verified ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Household Budget & Dietary Defaults */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 font-sans shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 flex items-center justify-center shrink-0">
                  <Utensils className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                    Household budget & dietary defaults
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Personalize AI Wizard meal plans, basket targets, and minimum price-drop alert thresholds.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 block">
                    Monthly budget (ZAR)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                      R
                    </span>
                    <input
                      type="number"
                      min={500}
                      max={100000}
                      step={100}
                      value={monthlyBudgetZar}
                      onChange={e =>
                        setMonthlyBudgetZar(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full h-11 pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-slate-900 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 block">
                    Alert threshold
                  </label>
                  <select
                    value={minDropAlertPercent}
                    onChange={e => setMinDropAlertPercent(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white cursor-pointer"
                  >
                    <option value={5}>5%+ price drop</option>
                    <option value={10}>10%+ price drop</option>
                    <option value={15}>15%+ price drop</option>
                    <option value={20}>20%+ price drop</option>
                    <option value={25}>25%+ price drop</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 block">
                    Household size
                  </label>
                  <select
                    value={householdSize}
                    onChange={e => setHouseholdSize(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white cursor-pointer"
                  >
                    <option value={1}>1 person</option>
                    <option value={2}>2 people</option>
                    <option value={4}>3–4 people</option>
                    <option value={6}>5+ people</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-600 block">
                  Dietary preferences (applied to AI Wizard & meal bundles)
                </span>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map(opt => {
                    const active = dietaryTags.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleToggleDietaryTag(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          active
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 4. Supermarkets in Comparisons with Real Brand Logos */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 font-sans shadow-2xs">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Object.keys(preferredStores) as StoreId[]).map(storeId => {
                  const included = preferredStores[storeId];
                  const displayLabel = STORE_DISPLAY_NAMES[storeId] || storeId;
                  return (
                    <button
                      key={storeId}
                      type="button"
                      onClick={() => handleToggleStore(storeId)}
                      aria-pressed={included}
                      className={`min-h-[52px] px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-all active:scale-[0.98] flex items-center justify-between gap-2.5 ${
                        included
                          ? 'bg-white text-slate-950 border-slate-300 shadow-2xs hover:border-slate-900'
                          : 'bg-slate-50 text-slate-400 border-slate-200 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StoreBrandLogo storeId={storeId} size="sm" />
                        <span className={`truncate ${included ? '' : 'line-through'}`}>
                          {displayLabel}
                        </span>
                      </div>
                      {included ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold shrink-0">
                          <Check className="w-3 h-3" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-500 text-[10px] font-semibold shrink-0">
                          <X className="w-3 h-3" />
                          <span>Excluded</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 5. Modern Cloud Sync & Price Alerts */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 font-sans shadow-2xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-700 flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-950 text-sm sm:text-base leading-snug">
                        Cloud sync & price alerts
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          user && !user.isGuest
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{user && !user.isGuest ? 'Live Sync' : 'Local Session'}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {user && !user.isGuest
                        ? `Connected as ${user.email}`
                        : 'Sign in to sync your basket & loyalty cards across devices'}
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
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-950 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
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
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-[0.98] text-slate-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all border border-slate-200"
                >
                  <Smartphone className="w-3.5 h-3.5 text-slate-700" />
                  <span>{isSendingTestNotif ? 'Checking specials...' : 'Send test alert'}</span>
                </button>
              </div>
            </section>

            {/* 6. Modern Profile Details & Preferences */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 font-sans shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-700 flex items-center justify-center shrink-0">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">Your name</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={e => setDisplayName(e.target.value)}
                      disabled={!user}
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-base sm:text-sm focus:outline-none focus:border-slate-950 focus:bg-white font-medium text-slate-900 disabled:opacity-60 transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      disabled={!user}
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-base sm:text-sm focus:outline-none focus:border-slate-950 focus:bg-white font-medium text-slate-900 disabled:opacity-60 transition-colors"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">Province</label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                  <select
                    value={preferredStoreLocation}
                    onChange={e => setPreferredStoreLocation(e.target.value)}
                    className="w-full pl-10 pr-4 h-11 rounded-xl bg-slate-50 border border-slate-200 text-base sm:text-sm focus:outline-none focus:border-slate-950 focus:bg-white font-medium text-slate-900 cursor-pointer transition-colors"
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

              <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5 space-y-3 text-xs text-slate-700">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="font-medium">
                    Notify me when tracked staples drop by {minDropAlertPercent}% or more
                  </span>
                  <input
                    type="checkbox"
                    checked={notifications}
                    onChange={e => setNotifications(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 accent-slate-950 cursor-pointer shrink-0"
                  />
                </label>

                <div className="border-t border-slate-200/70" />

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="font-medium">
                    Prioritize loyalty specials over regular shelf prices
                  </span>
                  <input
                    type="checkbox"
                    checked={showSavingSpecials}
                    onChange={e => setShowSavingSpecials(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 accent-slate-950 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* Save / Reset Actions */}
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="w-full min-h-[44px] px-4 rounded-xl text-xs font-bold text-slate-950 bg-[#FFE600] hover:bg-[#F5DC00] border border-amber-300/80 cursor-pointer transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shadow-2xs"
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

      {/* POPIA & Cryptographic Card Verification Notice */}
      <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 sm:p-5 flex gap-3.5 text-left">
        <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="font-bold text-emerald-950 text-sm">
            POPIA-Safe Verification & Encrypted Cloud Sync
          </h4>
          <p className="text-xs text-emerald-900/85 leading-relaxed">
            Your SA ID numbers are never stored in browser storage or plain text—we verify checksums server-side, hash credentials with SHA-256, and require 6-digit email OTP confirmation before unlocking member-only discounts.
          </p>
        </div>
      </div>

      {/* 2-Step Loyalty Card Verification + Camera Barcode Scanner Modal */}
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
                <div className="flex items-center gap-3">
                  <LoyaltyCardMiniArt
                    retailerKey={activeEditingProgram.key}
                    verified={Boolean(loyaltyCards[activeEditingProgram.key])}
                  />
                  <div>
                    <h3 className="font-bold text-slate-950 text-base">
                      {activeEditingProgram.storeName} · {activeEditingProgram.label}
                    </h3>
                    <p className="text-xs text-slate-500">{activeEditingProgram.digitHint}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeLoyaltyCardEditor}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeExistingRecord?.barcodeDigits && !otpStepActive && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block">
                    Verified Till Barcode
                  </span>
                  <LoyaltyBarcodePreview code={activeExistingRecord.barcodeDigits} />
                </div>
              )}

              {!otpStepActive ? (
                <form onSubmit={handleInitiateLoyaltyLink} className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        stopCameraScanner();
                        setCredentialType('barcode');
                        setIdentifierInput('');
                        setCardError('');
                      }}
                      className={`min-h-[36px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        credentialType === 'barcode'
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Card / Mobile No.
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopCameraScanner();
                        setCredentialType('sa_id');
                        setIdentifierInput('');
                        setCardError('');
                      }}
                      className={`min-h-[36px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        credentialType === 'sa_id'
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      SA ID Number
                    </button>
                  </div>

                  {/* Camera Barcode Scanner Trigger */}
                  {credentialType === 'barcode' && (
                    <div className="space-y-2">
                      {!isScanningBarcode ? (
                        <button
                          type="button"
                          onClick={startCameraBarcodeScanner}
                          className="w-full min-h-[40px] px-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
                        >
                          <ScanBarcode className="w-4 h-4 text-emerald-700" />
                          <span>Scan Physical Card or App Barcode</span>
                        </button>
                      ) : (
                        <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                          <video
                            ref={scannerVideoRef}
                            playsInline
                            muted
                            className="w-full h-40 object-cover"
                          />
                          <div className="p-2.5 bg-slate-950/90 text-white text-[11px] flex items-center justify-between gap-2">
                            <span className="truncate">{scannerStatus}</span>
                            <button
                              type="button"
                              onClick={stopCameraScanner}
                              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold shrink-0 cursor-pointer"
                            >
                              Stop
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      {credentialType === 'sa_id'
                        ? '13-Digit South African ID Number'
                        : 'Loyalty Card Barcode or SA Mobile Number'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={identifierInput}
                      onChange={e => setIdentifierInput(e.target.value)}
                      placeholder={
                        credentialType === 'sa_id'
                          ? 'e.g. 9001015009087'
                          : activeEditingProgram.placeholder
                      }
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
                      value={nicknameInput}
                      onChange={e => setNicknameInput(e.target.value)}
                      placeholder="e.g. Family Card"
                      className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-950 focus:bg-white"
                    />
                  </div>

                  {cardError && <p className="text-xs font-semibold text-red-600">{cardError}</p>}

                  <div className="pt-2 flex flex-col sm:flex-row gap-2">
                    <button
                      type="submit"
                      disabled={isSavingCard}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isSavingCard ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4 text-[#FFE600]" />
                      )}
                      <span>{isSavingCard ? 'Validating...' : 'Send Verification Code'}</span>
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
              ) : (
                <form onSubmit={handleConfirmLoyaltyOtp} className="space-y-3">
                  {otpNotice && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-medium leading-relaxed">
                      {otpNotice}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Enter 6-Digit Verification Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpInput}
                      onChange={e => setOtpInput(e.target.value)}
                      placeholder="123456"
                      className="w-full h-12 px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-lg font-bold tracking-[0.3em] text-center text-slate-900 focus:outline-none focus:border-slate-950 focus:bg-white"
                      autoFocus
                    />
                  </div>

                  {cardError && <p className="text-xs font-semibold text-red-600">{cardError}</p>}

                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStepActive(false);
                        setCardError('');
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingCard}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isSavingCard ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      <span>{isSavingCard ? 'Verifying...' : 'Verify & Unlock Discounts'}</span>
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Full-Screen High-Contrast Till Barcode Wallet Modal */}
      <AnimatePresence>
        {isTillWalletOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-white/95 backdrop-blur-md overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 text-left my-auto"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                    <Sun className="w-3.5 h-3.5" />
                    <span>High-Contrast Checkout Mode Active</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-950 mt-1.5">
                    Till Barcode Wallet
                  </h3>
                  <p className="text-xs text-slate-500">
                    Hold your screen steady at the till scanner to claim loyalty discounts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTillWalletOpen(false)}
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {verifiedProgramsWithBarcodes.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No verified cards with till barcodes yet. Link a card barcode above to display it here.
                </p>
              ) : (
                <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
                  {verifiedProgramsWithBarcodes.map(prog => {
                    const record = loyaltyCardDetails[prog.key]!;
                    return (
                      <div
                        key={prog.key}
                        className="border border-slate-200 rounded-2xl p-4 space-y-3 bg-slate-50/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <LoyaltyCardMiniArt retailerKey={prog.key} verified />
                            <span className="text-sm font-bold text-slate-950">
                              {prog.storeName} · {prog.label}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500">
                            {record.maskedLast4}
                          </span>
                        </div>

                        {record.barcodeDigits ? (
                          <LoyaltyBarcodePreview code={record.barcodeDigits} large />
                        ) : (
                          <div className="bg-white border border-slate-200 rounded-xl p-3 text-center text-xs font-mono font-semibold text-slate-800">
                            Linked via {record.maskedLast4} — provide ID/mobile at till
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsTillWalletOpen(false)}
                className="w-full min-h-[44px] rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Done scanning
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}