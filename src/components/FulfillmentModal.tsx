import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Search,
  Check,
  Truck,
  Store,
  ChevronRight,
  Navigation,
} from 'lucide-react';
import {
  requestUserLocation,
  findNearestBranches,
  fetchNearbyLiveBranches,
  geocodeSuburbQuery,
  getSavedOrFallbackCoordinates,
  saveUserCoordinates,
  resolveLocationFromCoordinates,
  resolveLocationWithReverseGeocode,
  subscribeToLocationUpdates,
  subscribeToBranchUpdates,
  getAccuracyBadge,
  searchSuburbs,
  SA_SUBURBS,
  SA_PROVINCES,
  SuburbEntry,
  BranchWithDistance,
  UserCoordinates
} from '../lib/locationService';
import { StoreBrandLogo } from './ui/RetailerLogos';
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
  const [liveSuburbMatches, setLiveSuburbMatches] = useState<SuburbEntry[]>([]);
  const [isSearchingSuburb, setIsSearchingSuburb] = useState(false);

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
    fetchNearbyLiveBranches(coords, { radiusKm: 15 }).catch(() => {});
    const unsubLoc = subscribeToLocationUpdates((nextCoords) => {
      setGpsCoords(nextCoords);
      setNearbyBranches(
        findNearestBranches(nextCoords, { maxDistanceKm: 35, limit: 3, fallbackToNearest: true })
      );
    });
    const unsubBranches = subscribeToBranchUpdates(() => {
      const latest = getSavedOrFallbackCoordinates();
      setNearbyBranches(
        findNearestBranches(latest, { maxDistanceKm: 35, limit: 3, fallbackToNearest: true })
      );
    });
    return () => {
      unsubLoc();
      unsubBranches();
    };
  }, [isOpen, settings]);

  // Live South African suburb/township/postal-code geocoding when query isn't in the quick list
  useEffect(() => {
    if (!isOpen) return;
    const q = searchQuery.trim();
    if (q.length < 3 || searchSuburbs(q).length >= 3) {
      setLiveSuburbMatches([]);
      setIsSearchingSuburb(false);
      return;
    }
    let active = true;
    setIsSearchingSuburb(true);
    const t = window.setTimeout(() => {
      geocodeSuburbQuery(q)
        .then((res) => {
          if (active) setLiveSuburbMatches(res);
        })
        .finally(() => {
          if (active) setIsSearchingSuburb(false);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [isOpen, searchQuery]);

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
  const localFilteredSuburbs = searchSuburbs(searchQuery);
  const filteredSuburbs = [
    ...localFilteredSuburbs,
    ...liveSuburbMatches.filter(
      (live) =>
        !localFilteredSuburbs.some(
          (loc) =>
            loc.suburb.toLowerCase() === live.suburb.toLowerCase() &&
            loc.province.toLowerCase() === live.province.toLowerCase()
        )
    )
  ];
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
        city: suburbItem.hub,
        province: suburbItem.province,
        postalCode: suburbItem.postalCode,
        source: 'saved' as const
      };
      saveUserCoordinates(suburbCoords);
      fetchNearbyLiveBranches(suburbCoords, { radiusKm: 15 }).catch(() => {});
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

  const handleApplyCustomTown = async () => {
    if (!trimmedQuery) return;
    setIsSearchingSuburb(true);
    try {
      const geocoded = await geocodeSuburbQuery(`${trimmedQuery}, ${customProvince}`);
      const best = geocoded[0];
      if (best) {
        await fetchNearbyLiveBranches(
          { lat: best.lat, lng: best.lng, suburbName: best.suburb, source: 'saved' },
          { radiusKm: 15 }
        ).catch(() => {});
        handleApply(best);
        return;
      }
    } finally {
      setIsSearchingSuburb(false);
    }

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

      setGpsStatusText('Finding nearby shops...');
      setGpsCoords(coords);
      await fetchNearbyLiveBranches(coords, { radiusKm: 15, force: true }).catch(() => {});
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
  const activeAreaTitle = tempSettings.suburb || resolvedLocationName || 'South Africa';
  const activeAreaSubtitle =
    gpsCoords.source === 'gps' && accuracyInfo.tier === 'high'
      ? `${tempSettings.hub || tempSettings.province} · Exact location`
      : `${tempSettings.hub || tempSettings.province} · Approximate area`;

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidthClass="sm:max-w-[560px]"
      title={
        <div>
          <span className="block text-base sm:text-lg font-bold text-[var(--text-primary)] font-display leading-snug tracking-tight">
            Location &amp; Store Pricing
          </span>
          <span className="block text-xs font-normal text-[var(--text-secondary)] mt-0.5">
            Prices adjust to your area and how you shop.
          </span>
        </div>
      }
      bodyClassName="p-4 sm:p-5 space-y-5 font-sans bg-[var(--surface)]"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs font-medium text-[var(--text-secondary)] font-sans truncate">
            <strong className="font-semibold text-[var(--text-primary)]">{activeAreaTitle}</strong>
            <span className="mx-1.5 text-[var(--text-tertiary)]">·</span>
            <span>{selectedMode === 'deliveryApp' ? 'Delivery Apps' : 'In-Store Shelf'}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              handleApply();
            }}
            className="ux-btn-accent min-h-[40px] px-6 text-xs font-bold cursor-pointer shrink-0"
          >
            Apply
          </button>
        </div>
      }
    >
      {/* 1. Clean Neutral Location Card (white surface, 1px hairline border, no telemetry) */}
      <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--surface-muted)] flex items-center justify-center text-[var(--text-primary)] shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--text-primary)] truncate leading-snug">
                {activeAreaTitle}
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                {activeAreaSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              handleDetectGPS();
            }}
            disabled={isLocating}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[34px] rounded-full bg-[#111827] hover:bg-[#1F2937] dark:bg-white dark:hover:bg-slate-200 text-white dark:text-[#0D0F12] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 shrink-0"
          >
            {isLocating && <Navigation className="w-3 h-3 animate-spin" />}
            <span>{isLocating ? (gpsStatusText || 'Locating...') : 'Use exact location'}</span>
          </button>
        </div>

        {gpsError && (
          <div className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800">
            {gpsError}
          </div>
        )}
      </div>

      {/* 2. Segmented 2-Column Selector: Pricing Mode */}
      <div className="space-y-2.5">
        <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
          Pricing Mode
        </span>

        <div className="grid grid-cols-2 gap-2.5">
          {(
            [
              {
                id: 'deliveryApp' as const,
                title: 'Delivery Apps',
                sub: 'Sixty60 & PnP ASAP! live app prices',
                pill: '60-min delivery',
                icon: Truck,
              },
              {
                id: 'inStore' as const,
                title: 'In-Store Shelf',
                sub: 'Physical supermarket aisle prices',
                pill: 'Walk-in',
                icon: Store,
              },
            ] as const
          ).map(({ id, title, sub, pill, icon: Icon }) => {
            const active = selectedMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setSelectedMode(id);
                }}
                aria-pressed={active}
                className={`p-3.5 rounded-2xl text-left cursor-pointer transition-all bg-[var(--surface-elevated)] flex flex-col justify-between gap-2.5 ${
                  active
                    ? 'border-2 border-[#111827] dark:border-white'
                    : 'border border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[var(--text-primary)]">
                      <Icon className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>{title}</span>
                    </span>
                    {active && (
                      <span className="w-4 h-4 rounded-full bg-[#111827] dark:bg-white text-white dark:text-[#0D0F12] flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{sub}</p>
                </div>

                <span className="inline-flex self-start text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)]">
                  {pill}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Closest Stores */}
      {nearbyBranches.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              {isShowingRegionalFallback ? 'Closest Regional Stores' : 'Closest Stores'}
            </span>
          </div>

          <div className="space-y-2">
            {nearbyBranches.map((br) => (
              <button
                type="button"
                key={br.id}
                onClick={() => {
                  triggerHaptic('light');
                  handleApply(undefined, br);
                }}
                className="w-full text-left px-3.5 py-3 bg-[var(--surface-elevated)] rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--border-strong)] flex items-center justify-between gap-3 cursor-pointer transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center shrink-0 p-1.5">
                    <StoreBrandLogo storeId={br.storeId} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate block leading-snug">
                      {br.name}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)] block truncate mt-0.5 tabular-nums">
                      {br.distanceFormatted} · {br.suburb}
                    </span>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)] transition-colors shrink-0" />
              </button>
            ))}
          </div>

          {onOpenNearbyStores && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNearbyStores();
              }}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 pt-0.5 cursor-pointer transition-colors"
            >
              <span>Browse all nearby stores →</span>
            </button>
          )}
        </div>
      )}

      {/* 4. Suburb & Town Search */}
      <div className="space-y-2">
        <label
          htmlFor="fulfillment-suburb-search"
          className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block"
        >
          Change Area
        </label>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)]" />
          <input
            id="fulfillment-suburb-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search suburb, town or postal code..."
            className="w-full min-h-[42px] pl-10 pr-3 py-2 text-base sm:text-sm bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[#111827] dark:focus:border-white transition-colors"
          />
        </div>

        <div className="max-h-40 overflow-y-auto divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-2xl bg-[var(--surface-elevated)]">
          {filteredSuburbs.map((item) => {
            const isCurrent = tempSettings.suburb === item.suburb;
            return (
              <button
                type="button"
                key={`${item.suburb}-${item.postalCode}`}
                onClick={() => handleApply(item)}
                className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between hover:bg-[var(--surface-muted)] cursor-pointer transition-colors ${
                  isCurrent ? 'bg-[var(--surface-muted)]/60' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isCurrent ? 'text-[#059669] dark:text-emerald-400' : 'text-[var(--text-tertiary)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {item.suburb}{' '}
                      <span className="text-[11px] font-normal text-[var(--text-secondary)] tabular-nums">
                        ({item.postalCode})
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {item.hub} · {item.province}
                    </div>
                  </div>
                </div>

                {isCurrent ? (
                  <span className="text-xs font-semibold text-[#059669] dark:text-emerald-400 flex items-center gap-1 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Selected
                  </span>
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
                )}
              </button>
            );
          })}

          {filteredSuburbs.length === 0 && (
            <div className="p-4 text-center space-y-3 bg-[var(--surface-muted)]/40">
              <p className="text-xs text-[var(--text-secondary)]">
                {isSearchingSuburb ? (
                  <>Searching South African areas for &ldquo;{trimmedQuery}&rdquo;...</>
                ) : (
                  <>
                    <span className="font-semibold text-[var(--text-primary)]">&ldquo;{trimmedQuery}&rdquo;</span>{' '}
                    isn&apos;t in our quick list yet—we&apos;ll pinpoint its coordinates below.
                  </>
                )}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
                <select
                  value={customProvince}
                  onChange={(e) => setCustomProvince(e.target.value)}
                  aria-label="Select province for custom location"
                  className="w-full sm:w-auto bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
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
                  className="ux-btn-accent w-full sm:w-auto px-4 py-2 text-xs cursor-pointer"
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
