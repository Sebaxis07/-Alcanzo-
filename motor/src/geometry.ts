export const METERS_PER_DEGREE = 111_200;
export const WALK_DETOUR_FACTOR = 1.3;
export const WALK_SPEED_MPS = 1.2;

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

export function walkSeconds(meters: number, speedMps = WALK_SPEED_MPS): number {
  if (meters <= 0) return 0;
  const speed = speedMps > 0 ? speedMps : WALK_SPEED_MPS;
  return Math.ceil((meters * WALK_DETOUR_FACTOR) / speed);
}

export function formatTimeHHMM(seconds: number): string {
  const normalized = ((Math.floor(seconds) % 86400) + 86400) % 86400;
  const h = Math.floor(normalized / 3600);
  const m = Math.floor((normalized % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseHHMMToSeconds(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  return h * 3600 + m * 60;
}
