import { useCallback, useEffect, useRef, useState } from 'react';
import type { GpsSample } from '../../guia/src/guideMachine';

export type LocationStatus =
  | 'locating'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'timeout';

export interface UseLiveLocationResult {
  status: LocationStatus;
  errorMessage: string | null;
  retry: () => void;
}

export function useLiveLocation(
  onSample: (sample: GpsSample) => void
): UseLiveLocationResult {
  const [status, setStatus] = useState<LocationStatus>('locating');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [highAccuracy, setHighAccuracy] = useState(true);
  const [attempt, setAttempt] = useState(0);

  const onSampleRef = useRef(onSample);
  onSampleRef.current = onSample;

  const retry = useCallback(() => {
    setStatus('locating');
    setErrorMessage(null);
    setHighAccuracy(true);
    setAttempt((n) => n + 1);
  }, []);

  // Reaccionar automáticamente si el usuario concede el permiso en el navegador
  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('permissions' in navigator) ||
      typeof navigator.permissions.query !== 'function'
    ) {
      return;
    }

    let cancelled = false;
    let permStatus: PermissionStatus | null = null;

    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((res) => {
        if (cancelled) return;
        permStatus = res;
        permStatus.onchange = () => {
          if (res.state === 'granted') {
            setStatus('locating');
            setErrorMessage(null);
            setHighAccuracy(true);
            setAttempt((n) => n + 1);
          } else if (res.state === 'denied') {
            setStatus('denied');
            setErrorMessage(
              'Permiso de ubicación bloqueado en el navegador o sistema. Actívalo y toca Reintentar.'
            );
          }
        };
      })
      .catch(() => {
        // Algunos navegadores no soportan permissions.query('geolocation')
      });

    return () => {
      cancelled = true;
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, []);

  // Escucha automática de ubicación con fallback de alta precisión -> red/Wi-Fi
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setErrorMessage('Sin GPS disponible: puedes avanzar los pasos manualmente.');
      return;
    }

    let active = true;

    const handlePosition = (pos: GeolocationPosition) => {
      if (!active) return;
      setStatus('active');
      setErrorMessage(null);
      onSampleRef.current({
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        speed: pos.coords.speed,
        timestampMs: pos.timestamp || Date.now(),
      });
    };

    const handleError = (err: GeolocationPositionError) => {
      if (!active) return;

      // Código 1 = PERMISSION_DENIED
      if (err.code === 1) {
        setStatus('denied');
        setErrorMessage(
          'Permiso de ubicación bloqueado en el navegador o sistema. Actívalo y toca Reintentar.'
        );
        return;
      }

      // Si falló alta precisión por timeout/señal débil, caer automáticamente a Wi-Fi/red
      if (highAccuracy) {
        setHighAccuracy(false);
        return;
      }

      if (err.code === 3) {
        setStatus('timeout');
        setErrorMessage(
          'No pudimos obtener tu ubicación a tiempo. Reintenta o avanza manualmente.'
        );
      } else {
        setStatus('unavailable');
        setErrorMessage(
          'Ubicación no disponible en este momento. Reintenta o avanza manualmente.'
        );
      }
    };

    const geoOptions: PositionOptions = highAccuracy
      ? { enableHighAccuracy: true, maximumAge: 4000, timeout: 10000 }
      : { enableHighAccuracy: false, maximumAge: 15000, timeout: 18000 };

    // Lectura inicial rápida + seguimiento continuo
    navigator.geolocation.getCurrentPosition(
      handlePosition,
      handleError,
      geoOptions
    );
    const watchId = navigator.geolocation.watchPosition(
      handlePosition,
      handleError,
      geoOptions
    );

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [highAccuracy, attempt]);

  return { status, errorMessage, retry };
}
