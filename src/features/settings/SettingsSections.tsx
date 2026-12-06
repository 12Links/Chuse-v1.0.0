import React from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Loader2,
  LogOut,
  MapPin,
  Navigation,
  Truck,
  Store,
  Bell,
  Cloud,
  RefreshCw,
  RotateCcw,
  Sun,
  Moon,
  Monitor,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import type { StoreId, UserProfile } from '../../types';
import type { FulfillmentSettings } from '../../components/FulfillmentModal';
import { SafeAvatar } from '../../components/ui/SafeAvatar';
import { StoreBrandLogo } from '../../components/ui/RetailerLogos';
import { DIETARY_OPTIONS, STORE_DISPLAY_NAMES } from './constants';
import type { ThemePreference } from '../../hooks/useTheme';

/* 1. Profile & Appearance Section */
interface ProfileSectionProps {
  user: UserProfile | null | undefined;
  displayName: string;
  setDisplayName: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  avatarUrl: string;
  isUploadingAvatar: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onAvatarChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  theme: ThemePreference;
  onChangeTheme: (t: ThemePreference) => void;
  onLogout: () => void;
}

export function ProfileSection({
  user,
  displayName,
  setDisplayName,
  email,
  setEmail,
  avatarUrl,
  isUploadingAvatar,
  fileInputRef,
  onAvatarChange,
  theme,
  onChangeTheme,
  onLogout,
}: ProfileSectionProps) {
  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              <SafeAvatar
                src={avatarUrl}
                alt={displayName}
                className="w-16 h-16 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] object-cover"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingAvatar}
                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full bg-slate-950 text-[#FFE600] border-2 border-[var(--surface-elevated)] flex items-center justify-center shadow-sm hover:bg-slate-800 cursor-pointer"
                aria-label="Upload profile photo"
              >
                {isUploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={onAvatarChange}
                className="hidden"
              />
            </div>

            <div className="min-w-0">
              <h3 className="text-base font-bold text-[var(--text-primary)] truncate">
                {displayName || 'Shopper'}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] break-all">{email}</p>
              {!user || user.isGuest ? (
                <Link
                  to="/auth"
                  className="inline-block mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Sign in to sync across devices →
                </Link>
              ) : (
                <span className="inline-block mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Signed in · Cloud sync enabled
                </span>
              )}
            </div>
          </div>

          {user && !user.isGuest && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-semibold text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          )}
        </div>

        {/* Full-width responsive inputs (zero overflow on 375px mobile & desktop) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--border-subtle)]">
          <div className="space-y-1.5 min-w-0">
            <label
              htmlFor="settings-display-name"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Display name
            </label>
            <input
              id="settings-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-w-0 h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-[#FFE600]"
            />
          </div>

          <div className="space-y-1.5 min-w-0">
            <label
              htmlFor="settings-email"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Email address
            </label>
            <input
              id="settings-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-w-0 h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-[#FFE600]"
            />
          </div>
        </div>
      </div>

      {/* Appearance (Light / Dark / System) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:p-5 space-y-3">
        <div>
          <h4 className="text-sm font-bold text-[var(--text-primary)]">Appearance</h4>
          <p className="text-xs text-[var(--text-secondary)]">
            Choose light mode, dark mode, or follow your phone settings.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'light' as ThemePreference, label: 'Light', icon: Sun },
              { id: 'dark' as ThemePreference, label: 'Dark', icon: Moon },
              { id: 'system' as ThemePreference, label: 'System', icon: Monitor },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTheme(id)}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-slate-950 dark:bg-[#FFE600] text-[#FFE600] dark:text-slate-950 border-slate-950 dark:border-[#FFE600]'
                    : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* 2. Location & Pricing Mode Section */
interface LocationPricingSectionProps {
  fulfillmentSettings: FulfillmentSettings;
  preferredStoreLocation: string;
  setPreferredStoreLocation: (v: string) => void;
  preferredStores: Record<StoreId, boolean>;
  onToggleStore: (store: StoreId) => void;
  onOpenFulfillmentModal: () => void;
  onOpenNearbyStoresModal: () => void;
}

const SA_PROVINCES = [
  'Gauteng',
  'Western Cape',
  'KwaZulu-Natal',
  'Eastern Cape',
  'Free State',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
];

export function LocationPricingSection({
  fulfillmentSettings,
  preferredStoreLocation,
  setPreferredStoreLocation,
  preferredStores,
  onToggleStore,
  onOpenFulfillmentModal,
  onOpenNearbyStoresModal,
}: LocationPricingSectionProps) {
  const isDelivery = fulfillmentSettings.mode === 'deliveryApp';

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <MapPin className="w-3.5 h-3.5" />
              <span>Active shopping area</span>
            </div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {fulfillmentSettings.suburb}
              {fulfillmentSettings.postalCode ? `, ${fulfillmentSettings.postalCode}` : ''}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {fulfillmentSettings.activeStoreBranchName
                ? `${fulfillmentSettings.activeStoreBranchName}${fulfillmentSettings.distanceFormatted ? ` · ${fulfillmentSettings.distanceFormatted}` : ''}`
                : `${fulfillmentSettings.hub || 'South Africa'} · ${fulfillmentSettings.province}`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenFulfillmentModal}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] text-slate-950 font-bold text-xs border border-amber-300 cursor-pointer"
            >
              Change location &amp; mode
            </button>
            <button
              type="button"
              onClick={onOpenNearbyStoresModal}
              className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text-primary)] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>View nearby stores</span>
            </button>
          </div>
        </div>

        {/* Crisp Delivery App vs In-Store Pricing Mode readout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <div
            className={`rounded-xl border p-3.5 ${
              isDelivery
                ? 'border-slate-950 dark:border-[#FFE600] bg-[var(--surface-muted)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface)] opacity-75'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Truck className="w-4 h-4" />
              <span>Delivery Apps (Sixty60, ASAP!)</span>
              {isDelivery && (
                <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
              Includes delivery fees per store (e.g. R35–R45) when comparing single-store vs split
              baskets.
            </p>
          </div>

          <div
            className={`rounded-xl border p-3.5 ${
              !isDelivery
                ? 'border-slate-950 dark:border-[#FFE600] bg-[var(--surface-muted)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface)] opacity-75'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Store className="w-4 h-4" />
              <span>In-Store Shelf Pricing</span>
              {!isDelivery && (
                <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
              Compares walk-in shelf and loyalty specials without app delivery fees.
            </p>
          </div>
        </div>

        {/* Province Fallback Select */}
        <div className="pt-2 space-y-1.5">
          <label
            htmlFor="settings-province"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Default province for regional specials
          </label>
          <select
            id="settings-province"
            value={preferredStoreLocation}
            onChange={(e) => setPreferredStoreLocation(e.target.value)}
            className="w-full sm:w-72 h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            {SA_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Included Supermarkets */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:p-5 space-y-3">
        <div>
          <h4 className="text-sm font-bold text-[var(--text-primary)]">
            Supermarkets included in comparisons
          </h4>
          <p className="text-xs text-[var(--text-secondary)]">
            Turn off chains you do not shop at so basket splits stay practical.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(Object.keys(STORE_DISPLAY_NAMES) as StoreId[]).map((storeId) => {
            const enabled = Boolean(preferredStores[storeId]);
            return (
              <label
                key={storeId}
                className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  enabled
                    ? 'border-[var(--border-subtle)] bg-[var(--surface)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 opacity-65'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <StoreBrandLogo storeId={storeId} size="sm" />
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {STORE_DISPLAY_NAMES[storeId]}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => onToggleStore(storeId)}
                  className="w-4 h-4 accent-slate-950 rounded cursor-pointer shrink-0"
                />
              </label>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* 3. Budget & Diet Section */
interface BudgetDietSectionProps {
  monthlyBudgetZar: number;
  setMonthlyBudgetZar: (v: number) => void;
  householdSize: number;
  setHouseholdSize: (v: number) => void;
  dietaryTags: string[];
  onToggleDietaryTag: (id: string) => void;
  showSavingSpecials: boolean;
  setShowSavingSpecials: (v: boolean) => void;
}

export function BudgetDietSection({
  monthlyBudgetZar,
  setMonthlyBudgetZar,
  householdSize,
  setHouseholdSize,
  dietaryTags,
  onToggleDietaryTag,
  showSavingSpecials,
  setShowSavingSpecials,
}: BudgetDietSectionProps) {
  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[var(--text-primary)] font-display">
            Monthly Grocery Budget &amp; Household
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Used for basket spending guidance and Meal Planner suggestions.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 min-w-0">
            <label
              htmlFor="settings-budget"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Monthly budget (ZAR)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--text-secondary)]">
                R
              </span>
              <input
                id="settings-budget"
                type="number"
                min={500}
                max={50000}
                step={250}
                value={monthlyBudgetZar}
                onChange={(e) => setMonthlyBudgetZar(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-11 pl-8 pr-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              Target: R{monthlyBudgetZar.toLocaleString('en-ZA').replace(/,/g, ' ')} / month
            </p>
          </div>

          <div className="space-y-1.5 min-w-0">
            <label
              htmlFor="settings-household"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Household size
            </label>
            <select
              id="settings-household"
              value={householdSize}
              onChange={(e) => setHouseholdSize(Number(e.target.value) || 2)}
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value={1}>1 person</option>
              <option value={2}>2 people</option>
              <option value={3}>3 people</option>
              <option value={4}>4 people</option>
              <option value={5}>5+ people (family)</option>
            </select>
          </div>
        </div>

        {/* Dietary preferences */}
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Utensils className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>Dietary preferences for Meal Planner &amp; filters</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {DIETARY_OPTIONS.map((opt) => {
              const active = dietaryTags.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onToggleDietaryTag(opt.id)}
                  className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Loyalty special priority */}
        <label className="flex items-start justify-between gap-3 pt-3 border-t border-[var(--border-subtle)] cursor-pointer">
          <div>
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Prioritise linked loyalty card specials
            </span>
            <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5">
              Highlight Xtra Savings, Smart Shopper, and WRewards deals when ranking items.
            </span>
          </div>
          <input
            type="checkbox"
            checked={showSavingSpecials}
            onChange={(e) => setShowSavingSpecials(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-950 rounded cursor-pointer shrink-0"
          />
        </label>
      </div>
    </section>
  );
}

/* 4. Alerts & Privacy Section */
interface AlertsPrivacySectionProps {
  notifications: boolean;
  setNotifications: (v: boolean) => void;
  pushAlertsEnabled: boolean;
  onTogglePushAlerts: (v: boolean) => void;
  minDropAlertPercent: number;
  setMinDropAlertPercent: (v: number) => void;
  isSendingTestNotif: boolean;
  notifFeedback: string;
  onTestNotification: () => void;
  isSyncingCart: boolean;
  syncFeedback: string;
  onTriggerManualSync?: () => void;
  onResetApp: () => void;
}

export function AlertsPrivacySection({
  notifications,
  setNotifications,
  pushAlertsEnabled,
  onTogglePushAlerts,
  minDropAlertPercent,
  setMinDropAlertPercent,
  isSendingTestNotif,
  notifFeedback,
  onTestNotification,
  isSyncingCart,
  syncFeedback,
  onTriggerManualSync,
  onResetApp,
}: AlertsPrivacySectionProps) {
  return (
    <section className="space-y-4">
      {/* Price Drop Alerts — Full-width non-truncated select at 375px & desktop */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--text-primary)]" />
          <h3 className="text-base font-bold text-[var(--text-primary)] font-display">
            Price Drop Alerts
          </h3>
        </div>

        <label className="flex items-start justify-between gap-3 cursor-pointer">
          <div>
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Track price drops on saved staples
            </span>
            <span className="block text-[11px] text-[var(--text-secondary)]">
              Get alerted when tracked items drop below their 30-day average.
            </span>
          </div>
          <input
            type="checkbox"
            checked={notifications}
            onChange={(e) => setNotifications(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-950 rounded cursor-pointer shrink-0"
          />
        </label>

        <label className="flex items-start justify-between gap-3 pt-3 border-t border-[var(--border-subtle)] cursor-pointer">
          <div>
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Device push notifications
            </span>
            <span className="block text-[11px] text-[var(--text-secondary)]">
              Allow browser or mobile notifications for verified specials.
            </span>
          </div>
          <input
            type="checkbox"
            checked={pushAlertsEnabled}
            onChange={(e) => onTogglePushAlerts(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-950 rounded cursor-pointer shrink-0"
          />
        </label>

        {/* Full-width threshold control so text NEVER clips (fixes "10% + price dro") */}
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
          <label
            htmlFor="settings-drop-threshold"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Minimum price drop to trigger an alert
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <select
              id="settings-drop-threshold"
              value={minDropAlertPercent}
              onChange={(e) => setMinDropAlertPercent(Number(e.target.value) || 10)}
              className="w-full sm:w-64 h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value={5}>5% or more price drop</option>
              <option value={10}>10% or more price drop</option>
              <option value={15}>15% or more price drop</option>
              <option value={20}>20% or more price drop</option>
            </select>

            <button
              type="button"
              onClick={onTestNotification}
              disabled={isSendingTestNotif}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              {isSendingTestNotif ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
              <span>Send test alert</span>
            </button>
          </div>
          {notifFeedback && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3 py-2 mt-2">
              {notifFeedback}
            </p>
          )}
        </div>
      </div>

      {/* Cloud Sync & Data Controls */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-semibold text-[var(--text-primary)]">Your data &amp; POPIA:</span>{' '}
            Your basket, suburb, and alert settings stay linked to your account so you can switch
            between phone and desktop. Loyalty ID and card numbers are hashed and verified via email
            OTP—never stored in plain text in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          {onTriggerManualSync && (
            <button
              type="button"
              onClick={onTriggerManualSync}
              disabled={isSyncingCart}
              className="min-h-[42px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
            >
              {isSyncingCart ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span>Sync basket now</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetApp}
            className="min-h-[42px] px-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset local cache &amp; basket</span>
          </button>
        </div>

        {syncFeedback && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">{syncFeedback}</p>
        )}
      </div>
    </section>
  );
}
