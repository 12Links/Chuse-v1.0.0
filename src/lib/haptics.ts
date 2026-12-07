/**
 * Safe, optional Capacitor Haptics helper.
 * Uses native Capacitor Haptics plugin when running inside Android/iOS WebView,
 * falls back to lightweight navigator.vibrate on supported mobile browsers,
 * and silently no-ops on desktop web without ever throwing or requiring native deps.
 */
export type HapticStyle = 'light' | 'medium' | 'success' | 'warning';

interface CapacitorHapticsBridge {
  impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  notification?: (opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
}

function getNativeHapticsPlugin(): CapacitorHapticsBridge | null {
  try {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { Haptics?: CapacitorHapticsBridge } } })
      .Capacitor;
    return cap?.Plugins?.Haptics ?? null;
  } catch {
    return null;
  }
}

export function triggerHaptic(style: HapticStyle = 'light'): void {
  if (typeof window === 'undefined') return;

  try {
    const haptics = getNativeHapticsPlugin();
    if (haptics) {
      if (style === 'success' && haptics.notification) {
        void haptics.notification({ type: 'SUCCESS' }).catch(() => {});
        return;
      }
      if (style === 'warning' && haptics.notification) {
        void haptics.notification({ type: 'WARNING' }).catch(() => {});
        return;
      }
      if (haptics.impact) {
        void haptics
          .impact({ style: style === 'medium' ? 'MEDIUM' : 'LIGHT' })
          .catch(() => {});
        return;
      }
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const pattern =
        style === 'success' ? [12, 24, 16] : style === 'warning' ? [25, 30, 25] : style === 'medium' ? 16 : 8;
      navigator.vibrate(pattern);
    }
  } catch {
    // Always silent on unsupported webviews
  }
}
