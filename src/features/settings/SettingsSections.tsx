import React from 'react';
import {
  Loader2,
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
  Check,
  Lock,
  LifeBuoy,
} from 'lucide-react';
import type { StoreId, UserProfile } from '../../types';
import type { FulfillmentSettings } from '../../components/FulfillmentModal';
import { StoreBrandLogo } from '../../components/ui/RetailerLogos';
import { DIETARY_OPTIONS, STORE_DISPLAY_NAMES } from './constants';
import type { ThemePreference } from '../../hooks/useTheme';

/* Smooth iOS / Linear-style Toggle Switch */
function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FFD600] focus:ring-offset-2 focus:ring-offset-[var(--surface-elevated)] ${
        checked ? 'bg-[#111827] dark:bg-[#FFD600]' : 'bg-[var(--switch-background)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 shadow-xs ${
          checked
            ? 'translate-x-6 bg-white dark:bg-[#111827]'
            : 'translate-x-1 bg-white dark:bg-slate-200'
        }`}
      />
    </button>
  );
}

/* 1. Profile Details & Appearance Section */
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
  onRequestDetailChange?: () => void;
}

export function ProfileSection({
  displayName,
  email,
  theme,
  onChangeTheme,
  onRequestDetailChange,
}: ProfileSectionProps) {
  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] font-display">
              Account Details
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Your name and email are locked after signup for account security.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)] shrink-0">
            <Lock className="w-3 h-3" />
            Locked
          </span>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 min-w-0">
              <label
                htmlFor="settings-display-name"
                className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]"
              >
                <span>Display name</span>
                <Lock className="w-3 h-3 text-[var(--text-tertiary)]" />
              </label>
              <input
                id="settings-display-name"
                type="text"
                readOnly
                disabled
                value={displayName}
                className="w-full min-w-0 h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-sm text-[var(--text-secondary)] cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label
                htmlFor="settings-email"
                className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]"
              >
                <span>Email address</span>
                <Lock className="w-3 h-3 text-[var(--text-tertiary)]" />
              </label>
              <input
                id="settings-email"
                type="email"
                readOnly
                disabled
                value={email}
                className="w-full min-w-0 h-11 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-sm text-[var(--text-secondary)] cursor-not-allowed"
              />
            </div>
          </div>

          {onRequestDetailChange && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <span className="text-[var(--text-secondary)]">
                Need to update your name or email address? Contact Chuse Support to verify and update it.
              </span>
              <button
                type="button"
                onClick={onRequestDetailChange}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] dark:bg-white text-white dark:text-[#0A0A0A] text-xs font-semibold cursor-pointer shrink-0 hover:opacity-90 transition-opacity"
              >
                <LifeBuoy className="w-3.5 h-3.5" />
                <span>Request Change</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Appearance (Light / Dark / System) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h4 className="text-sm font-bold text-[var(--text-primary)] font-display">Appearance</h4>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Choose light mode, dark mode, or follow your device settings.
          </p>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-3 gap-2.5">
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
                aria-pressed={active}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  active
                    ? 'border-2 border-[#111827] dark:border-white bg-[var(--surface-elevated)] text-[var(--text-primary)] font-bold'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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

/* 2. Location & Included Supermarkets Section */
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
      {/* Shopping Area & Pricing Mode */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-subtle)]">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--surface-muted)] flex items-center justify-center text-[var(--text-primary)] shrink-0 mt-0.5">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {fulfillmentSettings.suburb}
                {fulfillmentSettings.postalCode ? `, ${fulfillmentSettings.postalCode}` : ''}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {fulfillmentSettings.activeStoreBranchName
                  ? `${fulfillmentSettings.activeStoreBranchName}${fulfillmentSettings.distanceFormatted ? ` · ${fulfillmentSettings.distanceFormatted}` : ''}`
                  : `${fulfillmentSettings.hub || 'South Africa'} · ${fulfillmentSettings.province}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenFulfillmentModal}
              className="ux-btn-accent min-h-[38px] px-4 text-xs cursor-pointer"
            >
              Change location
            </button>
            <button
              type="button"
              onClick={onOpenNearbyStoresModal}
              className="min-h-[38px] px-3.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text-primary)] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Nearby stores</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div
            className={`rounded-xl p-3.5 ${
              isDelivery
                ? 'border-2 border-[#111827] dark:border-white bg-[var(--surface-elevated)]'
                : 'border border-[var(--border-subtle)] bg-[var(--surface)] opacity-70'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-primary)]">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Delivery Apps</span>
              </span>
              {isDelivery && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
              Sixty60 &amp; PnP ASAP! live app prices including per-store delivery fees.
            </p>
          </div>

          <div
            className={`rounded-xl p-3.5 ${
              !isDelivery
                ? 'border-2 border-[#111827] dark:border-white bg-[var(--surface-elevated)]'
                : 'border border-[var(--border-subtle)] bg-[var(--surface)] opacity-70'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-primary)]">
              <span className="inline-flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>In-Store Shelf</span>
              </span>
              {!isDelivery && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
              Physical supermarket aisle and loyalty card specials without delivery fees.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <label
              htmlFor="settings-province"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Default province for regional specials
            </label>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Used when exact GPS location is unavailable.
            </p>
          </div>
          <select
            id="settings-province"
            value={preferredStoreLocation}
            onChange={(e) => setPreferredStoreLocation(e.target.value)}
            className="w-full sm:w-56 h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#111827] dark:focus:border-white"
          >
            {SA_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Included Supermarkets — Grouped list with smooth toggle switches */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h4 className="text-sm font-bold text-[var(--text-primary)] font-display">
            Included Supermarkets
          </h4>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Choose which chains appear in price comparisons and basket splits.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {(Object.keys(STORE_DISPLAY_NAMES) as StoreId[]).map((storeId) => {
            const enabled = Boolean(preferredStores[storeId]);
            return (
              <div
                key={storeId}
                className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 hover:bg-[var(--surface-muted)]/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/90 flex items-center justify-center p-1 shrink-0">
                    <StoreBrandLogo storeId={storeId} size="sm" />
                  </div>
                  <span
                    className={`text-sm font-medium ${
                      enabled ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {STORE_DISPLAY_NAMES[storeId]}
                  </span>
                </div>

                <ToggleSwitch
                  checked={enabled}
                  onChange={() => onToggleStore(storeId)}
                  ariaLabel={`Include ${STORE_DISPLAY_NAMES[storeId]}`}
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* 3. Budget, Household & Dietary Preferences Section */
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
      {/* Grouped Budget & Household Card */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h3 className="text-sm font-bold text-[var(--text-primary)] font-display">
            Budget &amp; Household
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Track monthly grocery spend and tailor basket quantities.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <label
                htmlFor="settings-budget"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Monthly budget
              </label>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
                Target: R{monthlyBudgetZar.toLocaleString('en-ZA').replace(/,/g, ' ')} per month
              </p>
            </div>
            <div className="relative w-full sm:w-44 shrink-0">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[var(--text-secondary)]">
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
                className="w-full h-10 pl-8 pr-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#111827] dark:focus:border-white"
              />
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <label
                htmlFor="settings-household"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Household size
              </label>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Adjusts recommended pack sizes and meal quantities.
              </p>
            </div>
            <select
              id="settings-household"
              value={householdSize}
              onChange={(e) => setHouseholdSize(Number(e.target.value) || 2)}
              className="w-full sm:w-44 h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#111827] dark:focus:border-white shrink-0"
            >
              <option value={1}>1 person</option>
              <option value={2}>2 people</option>
              <option value={3}>3 people</option>
              <option value={4}>4 people</option>
              <option value={5}>5+ people</option>
            </select>
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-primary)]">
                Prioritise linked loyalty specials
              </span>
              <span className="block text-xs text-[var(--text-secondary)] mt-0.5">
                Surface Xtra Savings, Smart Shopper, and WRewards prices first.
              </span>
            </div>
            <ToggleSwitch
              checked={showSavingSpecials}
              onChange={setShowSavingSpecials}
              ariaLabel="Prioritise linked loyalty specials"
            />
          </div>
        </div>
      </div>

      {/* Grouped Dietary Preferences Card (clean interactive pill chips, zero buzzwords) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h4 className="text-sm font-bold text-[var(--text-primary)] font-display">
            Dietary Preferences
          </h4>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Highlight matching groceries and filter catalog results automatically.
          </p>
        </div>

        <div className="p-4 sm:p-5 flex flex-wrap gap-2">
          {DIETARY_OPTIONS.map((opt) => {
            const active = dietaryTags.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onToggleDietaryTag(opt.id)}
                aria-pressed={active}
                className={`min-h-[38px] px-4 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#111827] dark:bg-white text-white dark:text-[#0D0F12] border-[#111827] dark:border-white'
                    : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                {active && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* 4. Price Drop Alerts & Privacy/Sync Section */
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
      {/* Grouped Price Drop Alerts Card (zero text clipping on mobile or desktop) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h3 className="text-sm font-bold text-[var(--text-primary)] font-display">
            Price Drop Alerts
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Get notified when saved groceries drop below their 30-day average.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-primary)]">
                Track saved staple drops
              </span>
              <span className="block text-xs text-[var(--text-secondary)] mt-0.5">
                Monitor weekly shelf reductions across your active stores.
              </span>
            </div>
            <ToggleSwitch
              checked={notifications}
              onChange={setNotifications}
              ariaLabel="Track saved staple drops"
            />
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-primary)]">
                Device push notifications
              </span>
              <span className="block text-xs text-[var(--text-secondary)] mt-0.5">
                Allow browser or mobile alerts for verified specials.
              </span>
            </div>
            <ToggleSwitch
              checked={pushAlertsEnabled}
              onChange={onTogglePushAlerts}
              ariaLabel="Device push notifications"
            />
          </div>

          <div className="px-4 sm:px-5 py-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <label
                  htmlFor="settings-drop-threshold"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  Alert threshold
                </label>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Minimum drop percentage required before alerting you.
                </p>
              </div>

              <select
                id="settings-drop-threshold"
                value={minDropAlertPercent}
                onChange={(e) => setMinDropAlertPercent(Number(e.target.value) || 10)}
                className="w-full sm:w-52 h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-sm text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#111827] dark:focus:border-white shrink-0"
              >
                <option value={5}>5% or more</option>
                <option value={10}>10% or more</option>
                <option value={15}>15% or more</option>
                <option value={20}>20% or more</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onTestNotification}
                disabled={isSendingTestNotif}
                className="min-h-[38px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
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
              <p className="text-xs text-[#059669] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3.5 py-2.5">
                {notifFeedback}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Grouped Privacy & Sync Card */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h4 className="text-sm font-bold text-[var(--text-primary)] font-display">
            Privacy &amp; Sync
          </h4>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              ID and card details are hashed server-side and never stored in browser storage. Email
              OTP is required before linking cards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            {onTriggerManualSync && (
              <button
                type="button"
                onClick={onTriggerManualSync}
                disabled={isSyncingCart}
                className="min-h-[38px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer transition-colors"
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
              className="min-h-[38px] px-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset local cache &amp; basket</span>
            </button>
          </div>

          {syncFeedback && (
            <p className="text-xs text-[#059669] dark:text-emerald-400">{syncFeedback}</p>
          )}
        </div>
      </div>
    </section>
  );
}
