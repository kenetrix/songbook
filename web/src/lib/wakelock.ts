/**
 * Keeps the screen on until the signal is aborted. Browsers without support,
 * and pages without HTTPS, simply go on without it.
 */
export function keepScreenOn(signal: AbortSignal) {
  let lock: WakeLockSentinel | undefined;
  const request = async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      lock = await navigator.wakeLock?.request('screen');
      if (signal.aborted) await lock?.release();
    } catch {
      // Refused, e.g. because the battery is low.
    }
  };
  request();
  // The browser gives the lock up whenever the page is hidden.
  document.addEventListener('visibilitychange', request, { signal });
  signal.addEventListener('abort', () => lock?.release().catch(() => {}));
}
