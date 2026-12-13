import React, { useState, useEffect } from 'react';
import { 
  UserCoordinates, 
  BranchWithDistance, 
  findNearestBranches, 
  fetchNearbyLiveBranches,
  requestUserLocation, 
  getSavedOrFallbackCoordinates,
  getGoogleMapsDirectionsUrl,
  formatCoordinates,
  getAccuracyBadge,
  resolveLocationWithReverseGeocode,
  subscribeToLocationUpdates,
  subscribeToBranchUpdates
} from '../lib/locationService';
import { StoreId } from '../types';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { 
  MapPin, 
  Navigation, 
  Clock, 
  Phone, 
  Check, 
  AlertCircle, 
  Zap
} from 'lucide-react';
import { ResponsiveModal } from './ui/responsive-modal';

interface NearbyStoresModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStoreBranch: (branch: BranchWithDistance) => void;
  currentSelectedBranchId?: string;
}

export function NearbyStoresModal({
  isOpen,
  onClose,
  onSelectStoreBranch,
  currentSelectedBranchId
}: NearbyStoresModalProps) {
  const [userCoords, setUserCoords] = useState<UserCoordinates>(() => getSavedOrFallbackCoordinates());
  const [isLocating, setIsLocating] = useState(false);
  const [locatingStatus, setLocatingStatus] = useState('');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [selectedChainFilter, setSelectedChainFilter] = useState<StoreId | 'all'>('all');
  const [radiusKm, setRadiusKm] = useState<number>(15);
  const [branchVersion, setBranchVersion] = useState<number>(0);
  const [isLoadingLiveStores, setIsLoadingLiveStores] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setUserCoords(getSavedOrFallbackCoordinates());
    const unsubLoc = subscribeToLocationUpdates((nextCoords) => {
      setUserCoords(nextCoords);
    });
    const unsubBranches = subscribeToBranchUpdates(() => {
      setBranchVersion((v) => v + 1);
    });
    return () => {
      unsubLoc();
      unsubBranches();
    };
  }, [isOpen]);

  // Fetch live real-world OpenStreetMap supermarket branches around the active coordinates
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoadingLiveStores(true);
    fetchNearbyLiveBranches(userCoords, {
      radiusKm: radiusKm === 0 ? 50 : radiusKm,
      storeId: selectedChainFilter
    })
      .then(() => {
        if (active) setBranchVersion((v) => v + 1);
      })
      .finally(() => {
        if (active) setIsLoadingLiveStores(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, userCoords.lat, userCoords.lng, selectedChainFilter, radiusKm]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Trigger multi-sample high-accuracy GPS retrieval + reverse geocoding
  const handleDetectGPS = async () => {
    setIsLocating(true);
    setLocationError(null);
    setLocatingStatus('Finding your area...');
    try {
      const coords = await requestUserLocation({
        desiredAccuracyMeters: 20,
        maxWaitMs: 12000,
        allowCoarseFallback: true,
        onProgress: (liveCoords) => {
          setUserCoords(liveCoords);
          setLocatingStatus(
            liveCoords.accuracy
              ? `Pinpointing (±${Math.round(liveCoords.accuracy)} m)...`
              : 'Pinpointing location...'
          );
        }
      });
      setUserCoords(coords);
      setLocatingStatus('Finding nearby shops...');
      await Promise.all([
        resolveLocationWithReverseGeocode(coords, 35),
        fetchNearbyLiveBranches(coords, {
          radiusKm: radiusKm === 0 ? 50 : radiusKm,
          storeId: selectedChainFilter,
          force: true
        })
      ]);
      setUserCoords(getSavedOrFallbackCoordinates());
      setBranchVersion((v) => v + 1);
    } catch (err: any) {
      setLocationError(err.message || 'Could not detect your location.');
    } finally {
      setIsLocating(false);
      setLocatingStatus('');
    }
  };

  const accuracyInfo = getAccuracyBadge(userCoords.accuracy);

  // Compute nearest branches (0 represents nationwide / any distance)
  const nearestBranches = React.useMemo(() => {
    return findNearestBranches(userCoords, {
      storeId: selectedChainFilter,
      maxDistanceKm: radiusKm === 0 ? Infinity : radiusKm,
      limit: 30,
      fallbackToNearest: false
    });
  }, [userCoords, selectedChainFilter, radiusKm, branchVersion]);

  if (!isOpen) return null;

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidthClass="sm:max-w-2xl"
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] shrink-0">
            <Navigation className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <span className="block text-base font-bold text-[var(--text-primary)] font-display leading-snug">
              Nearby Supermarkets
            </span>
            <span className="block text-xs font-normal text-[var(--text-secondary)]">
              Branch distance, trading hours &amp; delivery availability
            </span>
          </div>
        </div>
      }
      bodyClassName="flex flex-col font-sans"
      footer={
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] font-sans">
          <span>Setting your store loads local branch pricing and delivery availability.</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:bg-[var(--surface-muted)] font-semibold text-[var(--text-primary)] cursor-pointer shrink-0 transition-all"
          >
            Done
          </button>
        </div>
      }
    >
      {/* Calm Location Action Bar */}
      <div className="p-3 sm:p-4 bg-[var(--surface-elevated)] border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-start gap-2.5 text-xs font-sans min-w-0">
          <span className="relative flex h-2.5 w-2.5 mt-1 shrink-0">
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600"></span>
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap leading-snug">
              <strong className="font-bold">
                {userCoords.source === 'gps' && accuracyInfo.tier === 'low' ? 'Approximate area · ' : ''}
                {userCoords.streetAddress ||
                  userCoords.suburbName ||
                  (userCoords.source === 'gps' ? 'Current area' : 'Sandton City')}
              </strong>
              {userCoords.source === 'gps' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border-subtle)] tabular-nums">
                  {accuracyInfo.label}
                  {accuracyInfo.metersText ? ` · ${accuracyInfo.metersText}` : ''}
                </span>
              )}
            </div>
            <span className="text-[11px] text-[var(--text-secondary)] font-mono block tabular-nums">
              {formatCoordinates(userCoords.lat, userCoords.lng, 4)}
              {userCoords.source === 'saved'
                ? ' · Saved area'
                : userCoords.source === 'default'
                  ? ' · Default area'
                  : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDetectGPS}
          disabled={isLocating}
          className="px-3.5 min-h-[38px] rounded-lg bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 disabled:opacity-50"
        >
          <Navigation className={`w-3.5 h-3.5 text-[#FFE600] ${isLocating ? 'animate-spin' : ''}`} />
          <span>{isLocating ? (locatingStatus || 'Finding area...') : 'Use exact location'}</span>
        </button>
      </div>

      {locationError && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{locationError}</span>
        </div>
      )}

      {/* Supermarket Brand Filter Pills */}
      <div className="p-3 bg-[var(--surface-muted)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedChainFilter('all')}
            className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer border ${
              selectedChainFilter === 'all'
                ? 'bg-slate-950 text-white border-slate-950'
                : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
            }`}
          >
            All chains
          </button>

          {(['checkers', 'pnp', 'woolworths', 'shoprite', 'spar', 'foodlovers', 'boxer'] as StoreId[]).map((stId) => {
            const theme = RETAILER_THEMES[stId];
            const isSelected = selectedChainFilter === stId;
            return (
              <button
                key={stId}
                type="button"
                onClick={() => setSelectedChainFilter(stId)}
                className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 border ${
                  isSelected
                    ? `${theme.badgeBg} ${theme.badgeText} font-black`
                    : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${theme.dotColor}`} />
                <span>{theme.shortName}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-[var(--border-subtle)]">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">Radius:</span>
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs rounded px-1.5 py-1 font-semibold text-[var(--text-primary)] cursor-pointer focus:outline-none tabular-nums"
          >
            <option value={5}>5 km</option>
            <option value={15}>15 km</option>
            <option value={35}>35 km</option>
            <option value={100}>100 km</option>
            <option value={0}>All SA</option>
          </select>
        </div>
      </div>

      {/* Branches List */}
      <div className="p-4 sm:p-5 space-y-3 font-sans">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-semibold mb-1 tabular-nums">
          <span>
            {nearestBranches.length} stores found{' '}
            {radiusKm === 0 ? 'across South Africa' : `within ${radiusKm} km`}
            {isLoadingLiveStores ? ' · Updating live...' : ''}
          </span>
          <span>Sorted by distance</span>
        </div>

        {nearestBranches.map((branch) => {
          const theme = RETAILER_THEMES[branch.storeId];
          const isSelected = currentSelectedBranchId === branch.id;
          const mapsUrl = getGoogleMapsDirectionsUrl(branch, userCoords);

          return (
            <div
              key={branch.id}
              className={`p-4 rounded-xl border transition-all bg-[var(--surface-elevated)] ${
                isSelected
                  ? 'border-emerald-600 ring-1 ring-emerald-600/30'
                  : 'border-[var(--border-subtle)] hover:border-slate-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${theme?.badgeBg || 'bg-slate-950'} ${theme?.badgeText || 'text-white'}`}
                    >
                      {theme?.shortName || branch.storeId}
                    </span>

                    <span className="px-2 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--text-primary)] font-bold text-xs flex items-center gap-1 tabular-nums">
                      <MapPin className="w-3 h-3 text-[var(--text-secondary)]" />
                      <span>{branch.distanceFormatted}</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded ${
                        branch.isOpenNow
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {branch.openStatusLabel}
                    </span>
                  </div>

                  <h4 className="text-sm sm:text-base font-bold text-[var(--text-primary)] leading-tight">
                    {branch.name}
                  </h4>

                  <p className="text-xs text-[var(--text-secondary)] leading-snug">{branch.address}</p>

                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {branch.hasSixty60 && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 flex items-center gap-1">
                        <Zap className="w-3 h-3" />
                        <span>Sixty60</span>
                      </span>
                    )}
                    {branch.hasAsap && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 flex items-center gap-1">
                        <Zap className="w-3 h-3" />
                        <span>PnP ASAP!</span>
                      </span>
                    )}
                    {branch.hasBakery && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--surface-muted)] text-[var(--text-primary)]">
                        Bakery
                      </span>
                    )}
                    {branch.hasDeli && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--surface-muted)] text-[var(--text-primary)]">
                        Deli
                      </span>
                    )}
                    {branch.hasLiquorShop && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--surface-muted)] text-[var(--text-primary)]">
                        Liquor
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStoreBranch(branch);
                      onClose();
                    }}
                    className={`w-full sm:w-auto px-4 min-h-[38px] rounded-full font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#FFE600] text-black border border-[#E5C800]'
                        : 'ux-btn-primary'
                    }`}
                  >
                    {isSelected ? <Check className="w-3.5 h-3.5" /> : null}
                    <span>{isSelected ? 'Active store' : 'Set as my store'}</span>
                  </button>

                  <div className="flex items-center gap-1.5 w-full sm:w-auto">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Directions</span>
                    </a>

                    {branch.phone && (
                      <a
                        href={`tel:${branch.phone.replace(/\s+/g, '')}`}
                        className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-primary)] text-xs flex items-center justify-center"
                        title={`Call ${branch.name}`}
                      >
                        <Phone className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {nearestBranches.length === 0 && (
          <div className="p-10 text-center space-y-3 bg-[var(--surface-muted)] rounded-xl border border-[var(--border-subtle)]">
            <MapPin className="w-8 h-8 text-[var(--text-secondary)] mx-auto" />
            <h4 className="font-bold text-[var(--text-primary)] text-sm">
              No stores found {radiusKm === 0 ? 'for this chain' : `within ${radiusKm} km`}
            </h4>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
              Outside major metros, branches can be further apart. Expand the radius to view the
              closest supermarkets across South Africa.
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {radiusKm !== 0 && (
                <button
                  type="button"
                  onClick={() => setRadiusKm(0)}
                  className="px-4 py-2 bg-slate-950 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Show closest across SA
                </button>
              )}
              {selectedChainFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedChainFilter('all')}
                  className="px-4 py-2 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-lg text-xs font-bold cursor-pointer"
                >
                  Show all chains
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </ResponsiveModal>
  );
}
