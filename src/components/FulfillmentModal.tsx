import React, { useState, useEffect } from 'react';
import {
  MapPin,
  X,
  Search,
  Check,
  Truck,
  Store,
  ChevronRight,
  Navigation,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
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
    setGpsStatusText('Locking satellites...');
    try {
      const coords = await requestUserLocation({
        desiredAccuracyMeters: 20,
        maxWaitMs: 10000,
        allowCoarseFallback: true,
        onProgress: (liveCoords) => {
          setGpsCoords(liveCoords);
          const badge = getAccuracyBadge(liveCoords.accuracy);
          setGpsStatusText(
            badge.metersText ? `Refining (${badge.metersText})...` : 'Refining GPS...'
          );
          setNearbyBranches(
            findNearestBranches(liveCoords, {
              maxDistanceKm: 35,
              limit: 3,
              fallbackToNearest: true
            })
          );
        }
      });

      setGpsStatusText('Identifying street & suburb...');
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
        setGpsError('Could not match your GPS coordinates to a South African region. Please search or enter your town below.');
      }
    } catch (err: any) {
      setGpsError(err.message || 'Could not access GPS location.');
    } finally {
      setIsLocating(false);
      setGpsStatusText('');
    }
  };

  const accuracyInfo = getAccuracyBadge(gpsCoords.accuracy);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ scale: 0.96, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 10 }}
          className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-hidden shadow-xl relative z-10 border border-slate-200 flex flex-col font-sans"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFE600] flex items-center justify-center text-slate-950 font-bold border border-amber-300/60">
                <MapPin className="w-5 h-5 text-slate-900" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-950 font-display tracking-tight leading-snug">
                  Choose Fulfillment & Store
                </h3>
                <p className="text-xs text-slate-500 font-sans">
                  Prices adjust to your town and delivery mode
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 rounded-xl bg-white border border-slate-200 hover:border-slate-300 active:scale-95 flex items-center justify-center text-slate-500 hover:text-slate-950 cursor-pointer transition-all shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
            {/* 1. GPS Auto-Locate Hero Card */}
            <div className="p-3.5 bg-gradient-to-r from-amber-50/80 to-yellow-50 border border-amber-200/80 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-slate-950 text-[#FFE600] flex items-center justify-center shadow-xs">
                    <Navigation className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-slate-950 block leading-tight">
                      Find Closest Supermarkets
                    </span>
                    <span className="text-[10px] text-slate-600 font-sans block">
                      {gpsCoords.source === 'gps' && gpsCoords.streetAddress
                        ? `Locked: ${gpsCoords.streetAddress}`
                        : 'Multi-sample high-accuracy GPS across South Africa'}
                    </span>
                    {gpsCoords.source === 'gps' && accuracyInfo.metersText && (
                      <span
                        className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          accuracyInfo.tier === 'high'
                            ? 'bg-emerald-100 text-emerald-800'
                            : accuracyInfo.tier === 'medium'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {accuracyInfo.metersText} · {accuracyInfo.label}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDetectGPS}
                  disabled={isLocating}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-900 text-[#FFE600] font-black text-xs font-sans flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
                >
                  <Navigation className={`w-3 h-3 ${isLocating ? 'animate-spin' : ''}`} />
                  <span>{isLocating ? (gpsStatusText || 'Locating...') : 'Use Exact GPS'}</span>
                </button>
              </div>

              {gpsError && (
                <div className="text-[11px] text-rose-700 bg-rose-50 p-2 rounded border border-rose-200">
                  {gpsError}
                </div>
              )}

              {/* Closest Supermarket Quick List */}
              {nearbyBranches.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-amber-200/60">
                  <span className="text-xs font-bold text-slate-600 font-sans block">
                    {isShowingRegionalFallback
                      ? 'Closest Regional Supermarkets (Outside 35 km Metro Radius):'
                      : 'Closest Supermarkets Around You:'}
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {nearbyBranches.map((br) => {
                      const theme = RETAILER_THEMES[br.storeId];
                      return (
                        <div
                          key={br.id}
                          onClick={() => handleApply(undefined, br)}
                          className="p-2 bg-white rounded-lg border border-slate-200 hover:border-slate-400 flex items-center justify-between gap-2 cursor-pointer transition-all hover:bg-slate-50 shadow-2xs group"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`text-[9px] font-sans font-bold uppercase px-1.5 py-0.2 rounded shrink-0 ${theme?.badgeBg || 'bg-slate-950'} ${theme?.badgeText || 'text-white'}`}>
                              {theme?.shortName || br.storeId}
                            </span>
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-slate-900 truncate block group-hover:text-black font-sans">
                                {br.name}
                              </span>
                              <span className="text-[10px] text-slate-500 font-sans flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{br.distanceFormatted} away • {br.suburb}, {br.province}</span>
                              </span>
                            </div>
                          </div>

                          <span className="text-[11px] font-sans font-bold text-slate-700 group-hover:text-black shrink-0 flex items-center gap-1">
                            Select <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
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
                      className="text-xs font-semibold text-slate-800 hover:text-black hover:underline flex items-center gap-1 pt-1 cursor-pointer font-sans"
                    >
                      <span>Explore all {SUPERMARKET_BRANCHES.length} supermarkets on live radar</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. Mode Toggle: Delivery App vs In-Store */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 font-sans block">
                1. Select Pricing Model
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                {/* Delivery App Card */}
                <button
                  type="button"
                  onClick={() => setSelectedMode('deliveryApp')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                    selectedMode === 'deliveryApp'
                      ? 'border-[#004D40] bg-[#004D40]/5 ring-2 ring-[#004D40]/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-[#008374]" />
                      <span className="text-xs font-black text-slate-950">
                        Delivery Apps
                      </span>
                    </div>
                    {selectedMode === 'deliveryApp' && (
                      <Check className="w-3.5 h-3.5 text-[#004D40] stroke-[3]" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-tight font-sans">
                    Checkers Sixty60 & PnP ASAP! prices & live app promos
                  </p>
                  <span className="inline-block mt-2 px-1.5 py-0.5 rounded text-[10px] font-sans font-bold bg-[#FFE600] text-black">
                    60-Min Ready
                  </span>
                </button>

                {/* In-Store Card */}
                <button
                  type="button"
                  onClick={() => setSelectedMode('inStore')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                    selectedMode === 'inStore'
                      ? 'border-slate-950 bg-slate-950/5 ring-2 ring-slate-950/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5">
                      <Store className="w-4 h-4 text-slate-700" />
                      <span className="text-xs font-black text-slate-950 font-sans">
                        In-Store Shelf
                      </span>
                    </div>
                    {selectedMode === 'inStore' && (
                      <Check className="w-3.5 h-3.5 text-slate-950 stroke-[3]" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-tight font-sans">
                    Hypermarket & Supermarket physical aisle prices
                  </p>
                  <span className="inline-block mt-2 px-1.5 py-0.5 rounded text-[10px] font-sans font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Walk-in Shelf
                  </span>
                </button>
              </div>
            </div>

            {/* 3. Suburb & Regional Town Search */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 font-sans block">
                2. Suburb, Town or Delivery Destination
              </label>

              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search town, suburb, or postal code (e.g. Ladysmith, KZN, 3370)..."
                  className="w-full min-h-[44px] pl-10 pr-3 py-2 text-base sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:bg-white transition-colors"
                />
              </div>

              {/* Suburb list */}
              <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white mt-2">
                {filteredSuburbs.map((item) => {
                  const isCurrent = tempSettings.suburb === item.suburb;
                  return (
                    <div
                      key={`${item.suburb}-${item.postalCode}`}
                      onClick={() => handleApply(item)}
                      className={`p-2.5 sm:p-3 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors ${
                        isCurrent ? 'bg-slate-50 font-bold' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <MapPin className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? 'text-rose-600' : 'text-slate-400'}`} />
                        <div>
                          <div className="text-xs font-bold text-slate-900 font-sans">
                            {item.suburb}{' '}
                            <span className="text-[10px] font-sans font-medium text-slate-500">
                              ({item.postalCode})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-sans">
                            {item.hub} • {item.province}
                          </div>
                        </div>
                      </div>

                      {isCurrent ? (
                        <span className="text-xs font-sans font-bold text-[#004D40] flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          Selected
                        </span>
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                      )}
                    </div>
                  );
                })}

                {filteredSuburbs.length === 0 && (
                  <div className="p-4 text-center space-y-3 bg-slate-50/70">
                    <p className="text-xs text-slate-600 font-sans">
                      <span className="font-bold text-slate-900">"{trimmedQuery}"</span> isn't in our quick directory yet — you can still set it as your town below.
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
                      <select
                        value={customProvince}
                        onChange={(e) => setCustomProvince(e.target.value)}
                        aria-label="Select province for custom location"
                        className="w-full sm:w-auto bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-950"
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
                        className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-[#FFE600] text-xs font-bold cursor-pointer transition-colors"
                      >
                        Use "{trimmedQuery}"
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 pb-safe border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <div className="text-xs text-slate-600 font-sans truncate">
              Currently: <strong className="text-slate-900">{tempSettings.suburb}</strong>{' '}
              {tempSettings.distanceFormatted && (
                <span className="text-emerald-700 font-sans font-semibold tabular-nums">
                  ({tempSettings.distanceFormatted})
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleApply()}
              className="min-h-[44px] px-4 bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] text-slate-950 font-bold text-xs rounded-xl transition-all cursor-pointer border border-amber-300/80 shrink-0"
            >
              Apply Settings
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
