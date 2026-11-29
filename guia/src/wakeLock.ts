/**
 * Manejo de Screen Wake Lock para mantener la pantalla encendida durante la guía,
 * re-solicitándolo automáticamente al volver a primer plano (Sección 7).
 */
export function attachWakeLock(): () => void {
  let sentinel: { release: () => Promise<void> } | null = null;
  let active = true;

  const requestLock = async () => {
    if (!active) return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        sentinel = await nav.wakeLock.request('screen');
      }
    } catch {
      // El dispositivo o iOS puede negar Wake Lock sin romper la guía
    }
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void requestLock();
    }
  };

  void requestLock();
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    active = false;
    document.removeEventListener('visibilitychange', handleVisibility);
    if (sentinel) {
      void sentinel.release().catch(() => {});
      sentinel = null;
    }
  };
}

/**
 * Aviso sonoro suave vía Web Audio API (funciona también en iPhone donde
 * `navigator.vibrate` no está soportado).
 */
export function playAlertBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Audio puede requerir interacción previa del usuario
  }
}
