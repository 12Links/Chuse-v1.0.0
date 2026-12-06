import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Search,
  Check,
  Truck,
  Store,
  ChevronRight,
  Navigation,
  ArrowRight
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  requestUserLocation,
  findNearestBranches,
  getSavedOrFallbackCoordinates,
  saveUserCoordinates,
  resolveLocationFromCoordinates,
  resolveLocationWithReverseGeocode,
  subscribeToLocationUpdates,
  getAccuracyBadge,
  searchSuburbs,
  SA_SUBURBS,
  SA_PROVINCES,
  SuburbEntry,
  BranchWithDistance,
  UserCoordinates
} from '../lib/locationService';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { SUPERMARKET_BRANCHES } from '../data/supermarketBranches';
import { ResponsiveModal } from './ui/responsive-modal';
import { triggerHaptic } from '../lib/haptics';

export interface FulfillmentSettings {
  suburb: string;
  postalCode: string;
  province: string;
  hub: string;
  mode: 'deliveryApp' | 'inStore'; // Sixty60/ASAP! vs In-Store Shelf
  activeStoreBranchId?: string;
  activeStoreBranchName?: string;
  distanceFormatted?: string;
}

interface FulfillmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: FulfillmentSettings;
  onSave: (newSettings: FulfillmentSettings) => void;
  onOpenNearbyStores?: () => void;
}

export const POPULAR_SUBURBS: SuburbEntry[] = SA_SUBURBS;

export function FulfillmentModal({
  isOpen,
  onClose,
  settings,
  onSave,
  onOpenNearbyStores
}: FulfillmentModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMode, setSelectedMode] = useState<'deliveryApp' | 'inStore'>(settings.mode);
  const [tempSettings, setTempSettings] = useState<FulfillmentSettings>(settings);
  const [customProvince, setCustomProvince] = useState<string>(settings.province || 'KwaZulu-Natal');

  // GPS State
  const [isLocating, setIsLocating] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<UserCoordinates>(() =>
    getSavedOrFallbackCoordinates()
  );
  const [gpsStatusText, setGpsStatusText] = useState<string>('');
  const [nearbyBranches, setNearbyBranches] = useState<BranchWithDistance[]>(() => {
    const coords = getSavedOrFallbackCoordinates();
    return findNearestBranches(coords, { maxDistanceKm: 35, limit: 3, fallbackToNearest: true });
  });
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Sync modal state whenever it opens or external settings update (e.g. after background GPS)
  useEffect(() => {
    if (!isOpen) return;
    setTempSettings(settings);
    setSelectedMode(settings.mode);
    setCustomProvince(settings.province || 'KwaZulu-Natal');
    const coords = getSavedOrFallbackCoordinates();
    setGpsCoords(coords);
    setNearbyBranches(
      findNearestBranches(coords, { maxDistanceKm: 35, limit: 3, fallbackToNearest: true })
    );
    return subscribeToLocationUpdates((nextCoords) => {
      setGpsCoords(nextCoords);
      setNearbyBranches(
        findNearestBranches(nextCoords, { maxDistanceKm: 35, limit: 3, fallbackToNearest: true })
      );
    });
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trimmedQuery = searchQuery.trim();
  const filteredSuburbs = searchSuburbs(searchQuery);
  const isShowingRegionalFallback = nearbyBranches.length > 0 && Boolean(nearbyBranches[0].isOutsideRadius);

  const handleApply = (suburbItem?: SuburbEntry, branch?: BranchWithDistance) => {
    let final: FulfillmentSettings;

    if (branch) {
      // Preserve live GPS coordinates if already locked so distances to other stores stay accurate
      const currentCoords = getSavedOrFallbackCoordinates();
      if (currentCoords.source !== 'gps') {
        saveUserCoordinates({
          lat: branch.coordinates.lat,
          lng: branch.coordinates.lng,
          suburbName: branch.suburb,
          source: 'saved'
        });
      }
      final = {
        suburb: currentCoords.source === 'gps' && currentCoords.suburbName ? currentCoords.suburbName : branch.suburb,
        postalCode: currentCoords.postalCode || branch.postalCode,
        province: currentCoords.province || branch.province,
        hub: currentCoords.city || branch.city,
        mode: selectedMode,
        activeStoreBranchId: branch.id,
        activeStoreBranchName: branch.name,
        distanceFormatted: branch.distanceFormatted
      };
    } else if (suburbItem) {
      const suburbCoords = {
        lat: suburbItem.lat,
        lng: suburbItem.lng,
        suburbName: suburbItem.suburb,
        source: 'saved' as const
      };
      saveUserCoordinates(suburbCoords);
      const closestForSuburb = findNearestBranches(suburbCoords, {
        maxDistanceKm: 35,
        limit: 1,
        fallbackToNearest: true
      })[0];

      final = {
        suburb: suburbItem.suburb,
        postalCode: suburbItem.postalCode,
        province: suburbItem.province,
        hub: suburbItem.hub,
        mode: selectedMode,
        activeStoreBranchId: closestForSuburb?.id,
        activeStoreBranchName: closestForSuburb?.name,
        distanceFormatted: closestForSuburb?.distanceFormatted
      };
    } else {
      final = {
        ...tempSettings,
        mode: selectedMode
      };
    }

    onSave(final);
    onClose();
  };

  const handleApplyCustomTown = () => {
    if (!trimmedQuery) return;
    const isPostalCode = /^\d{4}$/.test(trimmedQuery);
    const formattedName = trimmedQuery.replace(/\b\w/g, (c) => c.toUpperCase());

    const final: FulfillmentSettings = {
      suburb: isPostalCode ? `Postal Area ${trimmedQuery}` : formattedName,
      postalCode: isPostalCode ? trimmedQuery : '',
      province: customProvince,
      hub: customProvince,
      mode: selectedMode
    };

    onSave(final);
    onClose();
  };

  const handleDetectGPS = async () => {
    setIsLocating(true);
    setGpsError(null);
    setGpsStatusText('Finding area...');
    try {
      const coords = await requestUserLocation({
        desiredAccuracyMeters: 20,
        maxWaitMs: 10000,
        allowCoarseFallback: true,
        onProgress: (liveCoords) => {
          setGpsCoords(liveCoords);
          setGpsStatusText('Pinpointing area...');
          setNearbyBranches(
            findNearestBranches(liveCoords, {
              maxDistanceKm: 35,
              limit: 3,
              fallbackToNearest: true
            })
          );
        }
      });

      setGpsStatusText('Checking suburb...');
      setGpsCoords(coords);
      const branches = findNearestBranches(coords, {
        maxDistanceKm: 35,
        limit: 3,
        fallbackToNearest: true
      });
      setNearbyBranches(branches);

      const resolved =
        (await resolveLocationWithReverseGeocode(coords, 35)) ||
        resolveLocationFromCoordinates(coords, 35);

      if (resolved) {
        const autoApplied: FulfillmentSettings = {
          ...tempSettings,
          suburb: resolved.suburb,
          postalCode: resolved.postalCode,
          province: resolved.province,
          hub: resolved.hub,
          activeStoreBranchId: resolved.branch?.id,
          activeStoreBranchName: resolved.branch?.name,
          distanceFormatted: resolved.distanceFormatted,
          mode: selectedMode
        };
        setTempSettings(autoApplied);
        onSave(autoApplied);
        setGpsCoords(getSavedOrFallbackCoordinates());
      } else {
        setGpsError('Could not match your location to a South African area. Search or type your town below.');
      }
    } catch (err: any) {
      setGpsError(err.message || 'Could not access your location.');
    } finally {
      setIsLocating(false);
      setGpsStatusText('');
    }
  };

  const accuracyInfo = getAccuracyBadge(gpsCoords.accuracy);
  const resolvedLocationName = gpsCoords.streetAddress || gpsCoords.suburbName;

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidthClass="sm:max-w-lg"
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] shrink-0">
            <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <span className="block text-base font-bold text-[var(--text-primary)] font-display leading-snug">
              Area &amp; Pricing Mode
            </span>
            <span className="block text-xs font-normal text-[var(--text-secondary)]">
              Compare delivery app or in-store shelf prices for your area
            </span>
          </div>
        </div>
      }
      bodyClassName="p-4 sm:p-5 space-y-5 font-sans"
      footer={
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-[var(--text-secondary)] font-sans truncate">
            Area: <strong className="text-[var(--text-primary)]">{tempSettings.suburb}</strong>{' '}
            {tempSettings.distanceFormatted && (
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                ({tempSettings.distanceFormatted})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              handleApply();
            }}
            className="min-h-[44px] px-5 bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] text-slate-950 font-bold text-xs rounded-xl transition-all cursor-pointer border border-amber-300/80 shrink-0"
          >
            Apply Settings
          </button>
        </div>
      }
    >
      {/* 1. Calm Location Card (toned down neutral surface, zero alarming red pills) */}
      <div className="p-3.5 bg-[var(--surface-muted)] border border-[var(--border-subtle)] rounded-xl space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-950 text-[#FFE600] flex items-center justify-center shrink-0 mt-0.5">
              <Navigation className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[var(--text-primary)] block leading-tight">
                {gpsCoords.source === 'gps' && resolvedLocationName
                  ? accuracyInfo.tier === 'low'
                    ? `Approximate area · ${resolvedLocationName}`
                    : resolvedLocationName
                  : 'Find closest supermarkets'}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block leading-snug mt-0.5">
                {gpsCoords.source === 'gps'
                  ? accuracyInfo.tier === 'high'
                    ? 'Exact location active for nearby branches'
                    : 'Using approximate area — tap Use exact location to refine'
                  : 'Use your location for branch distances and delivery availability'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              handleDetectGPS();
            }}
            disabled={isLocating}
            className="px-3 min-h-[36px] rounded-lg bg-slate-950 hover:bg-slate-800 text-[#FFE600] font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Navigation className={`w-3 h-3 ${isLocating ? 'animate-spin' : ''}`} />
            <span>{isLocating ? (gpsStatusText || 'Locating...') : 'Use exact location'}</span>
          </button>
        </div>

        {gpsError && (
          <div className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800">
            {gpsError}
          </div>
        )}

        {/* Closest Supermarket Quick List */}
        {nearbyBranches.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
              {isShowingRegionalFallback
                ? 'Closest regional supermarkets (outside 35 km radius):'
                : 'Closest supermarkets near you:'}
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              {nearbyBranches.map((br) => {
                const theme = RETAILER_THEMES[br.storeId];
                return (
                  <button
                    type="button"
                    key={br.id}
                    onClick={() => handleApply(undefined, br)}
                    className="w-full text-left p-2.5 bg-[var(--surface-elevated)] rounded-xl border border-[var(--border-subtle)] hover:border-slate-400 flex items-center justify-between gap-2 cursor-pointer transition-all group"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${theme?.badgeBg || 'bg-slate-950'} ${theme?.badgeText || 'text-white'}`}
                      >
                        {theme?.shortName || br.storeId}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate block">
                          {br.name}
                        </span>
                        <span className="text-[10.5px] text-[var(--text-secondary)] flex items-center gap-1 tabular-nums">
                          <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                          <span className="truncate">
                            {br.distanceFormatted} · {br.suburb}, {br.province}
                          </span>
                        </span>
                      </div>
                    </div>

                    <span className="text-[11px] font-bold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] shrink-0 flex items-center gap-1">
                      Select <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                );
              })}
            </div>

            {onOpenNearbyStores && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNearbyStores();
                }}
                className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1 pt-1 cursor-pointer"
              >
                <span>View all {SUPERMARKET_BRANCHES.length} nearby stores</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. Tactile Animated Toggle: Delivery Apps vs In-Store Shelf */}
      <div className="space-y-2.5">
        <label className="text-xs font-bold text-[var(--text-primary)] block">
          1. Pricing mode
        </label>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-subtle)] relative">
          {(
            [
              {
                id: 'deliveryApp' as const,
                title: 'Delivery Apps',
                sub: 'Checkers Sixty60, PnP ASAP! & Dash',
                icon: Truck,
              },
              {
                id: 'inStore' as const,
                title: 'In-Store Shelf',
                sub: 'Walk-in shelf & loyalty specials',
                icon: Store,
              },
            ] as const
          ).map(({ id, title, sub, icon: Icon }) => {
            const active = selectedMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setSelectedMode(id);
                }}
                className="relative p-3 rounded-lg text-left cursor-pointer transition-colors"
              >
                {active && (
                  <motion.div
                    layoutId="pricing-mode-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] shadow-xs"
                  />
                )}
                <div className="relative z-10 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Icon className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>{title}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 stroke-[3]" />}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Suburb & Regional Town Search */}
      <div className="space-y-2">
        <label className="text-xs font-bold text-[var(--text-primary)] block">
          2. Suburb, town or postal code
        </label>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search suburb, town or postal code (e.g. Sandton, Centurion, 0157)..."
            className="w-full min-h-[44px] pl-10 pr-3 py-2 text-base sm:text-sm bg-[var(--surface)] border border-[var(--border-subtle)] rounded-xl text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-slate-900 transition-colors"
          />
        </div>

        <div className="max-h-44 overflow-y-auto divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl bg-[var(--surface-elevated)] mt-2">
          {filteredSuburbs.map((item) => {
            const isCurrent = tempSettings.suburb === item.suburb;
            return (
              <button
                type="button"
                key={`${item.suburb}-${item.postalCode}`}
                onClick={() => handleApply(item)}
                className={`w-full text-left p-2.5 sm:p-3 flex items-center justify-between hover:bg-[var(--surface-muted)] cursor-pointer transition-colors ${
                  isCurrent ? 'bg-[var(--surface-muted)]/70' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isCurrent ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--text-secondary)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {item.suburb}{' '}
                      <span className="text-[10.5px] font-medium text-[var(--text-secondary)] tabular-nums">
                        ({item.postalCode})
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[var(--text-secondary)]">
                      {item.hub} · {item.province}
                    </div>
                  </div>
                </div>

                {isCurrent ? (
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Selected
                  </span>
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                )}
              </button>
            );
          })}

          {filteredSuburbs.length === 0 && (
            <div className="p-4 text-center space-y-3 bg-[var(--surface-muted)]/50">
              <p className="text-xs text-[var(--text-secondary)]">
                <span className="font-bold text-[var(--text-primary)]">&ldquo;{trimmedQuery}&rdquo;</span>{' '}
                isn&apos;t in our quick list yet—you can still set it as your town below.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
                <select
                  value={customProvince}
                  onChange={(e) => setCustomProvince(e.target.value)}
                  aria-label="Select province for custom location"
                  className="w-full sm:w-auto bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  {SA_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleApplyCustomTown}
                  className="w-full sm:w-auto px-3.5 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-[#FFE600] text-xs font-bold cursor-pointer"
                >
                  Use &ldquo;{trimmedQuery}&rdquo;
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ResponsiveModal>
  );
}
