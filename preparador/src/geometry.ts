export const METERS_PER_DEGREE = 111_200;
export const WALK_DETOUR_FACTOR = 1.3;
export const WALK_SPEED_MPS = 1.2;
export const TRANSFER_RADIUS_METERS = 300;
export const ORIGIN_DEST_RADIUS_METERS = 900;

/**
 * Aproximación plana de la sección 5.1:
 * 111.200 m por grado, longitud corregida por el coseno de la latitud del primer punto.
 */
export function flatDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const cosLat = Math.cos((lat1 * Math.PI) / 180);
  const dLat = (lat2 - lat1) * METERS_PER_DEGREE;
  const dLon = (lon2 - lon1) * METERS_PER_DEGREE * cosLat;
  return Math.hypot(dLat, dLon);
}

/**
 * Tiempo a pie en segundos: ceil(metros * 1.3 / 1.2)
 */
export function walkSeconds(meters: number): number {
  if (meters <= 0) return 0;
  return Math.ceil((meters * WALK_DETOUR_FACTOR) / WALK_SPEED_MPS);
}

/**
 * Convierte HH:MM:SS (incluyendo horas >= 24:00:00) a segundos desde inicio del día de servicio.
 * Retorna null si el formato es inválido o vacío.
 */
export function parseGtfsTimeToSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(':');
  if (parts.length !== 3) return null;

  const h = Number(parts[0]);
  const m = Number(parts[1]);
  const s = Number(parts[2]);

  if (
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    !Number.isInteger(s) ||
    h < 0 ||
    m < 0 ||
    m > 59 ||
    s < 0 ||
    s > 59
  ) {
    return null;
  }

  return h * 3600 + m * 60 + s;
}
