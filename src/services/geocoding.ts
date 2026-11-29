import type { AddressSuggestion, City } from '../types/app';

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    osm_id?: number;
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    district?: string;
    locality?: string;
    state?: string;
    country?: string;
    countrycode?: string;
  };
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    road?: string;
    house_number?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    state?: string;
  };
}

function formatPhotonFeature(feature: PhotonFeature, idx: number): AddressSuggestion | null {
  const coords = feature.geometry?.coordinates;
  const props = feature.properties;
  if (!coords || coords.length < 2 || !props) return null;

  const [lng, lat] = coords;
  const streetLine = [props.street ?? props.name, props.housenumber]
    .filter(Boolean)
    .join(' ')
    .trim();

  const label = streetLine || props.name || props.locality || 'Ubicación en mapa';
  const secondaryParts = [props.district, props.city, props.state].filter(
    (part): part is string => Boolean(part && part !== label)
  );
  const uniqueSecondary = Array.from(new Set(secondaryParts)).join(', ');

  return {
    id: `${props.osm_id ?? idx}-${lat.toFixed(5)}-${lng.toFixed(5)}`,
    label,
    secondary: uniqueSecondary || 'Chile',
    lat,
    lng,
  };
}

export async function searchAddresses(
  query: string,
  city?: City,
  signal?: AbortSignal
): Promise<AddressSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const biasedQuery = city
    ? `${trimmed}, ${city.name}, Chile`
    : `${trimmed}, Chile`;

  // 1. Primary: Photon (Komoot) — fast, free, no API key
  try {
    const params = new URLSearchParams({
      q: biasedQuery,
      limit: '6',
    });
    if (city) {
      params.set('lat', String(city.center.lat));
      params.set('lon', String(city.center.lng));
    }

    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
    });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const features = (data.features ?? []).filter(
        (f) =>
          !f.properties?.countrycode ||
          f.properties.countrycode.toUpperCase() === 'CL'
      );
      const mapped = features
        .map((f, idx) => formatPhotonFeature(f, idx))
        .filter((item): item is AddressSuggestion => item !== null);
      if (mapped.length > 0) {
        return mapped;
      }
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    // Fallback to Nominatim below
  }

  // 2. Fallback: Nominatim (OpenStreetMap)
  const nomParams = new URLSearchParams({
    q: biasedQuery,
    format: 'jsonv2',
    addressdetails: '1',
    countrycodes: 'cl',
    limit: '6',
    'accept-language': 'es',
  });

  const nomRes = await fetch(
    `https://nominatim.openstreetmap.org/search?${nomParams.toString()}`,
    { signal }
  );

  if (!nomRes.ok) {
    throw new Error('No se pudieron buscar direcciones en este momento.');
  }

  const items = (await nomRes.json()) as NominatimItem[];
  return items.map((item) => {
    const road = [item.address?.road, item.address?.house_number]
      .filter(Boolean)
      .join(' ')
      .trim();
    const cityPart =
      item.address?.city ??
      item.address?.town ??
      item.address?.municipality ??
      item.address?.suburb ??
      '';
    const label = road || item.display_name.split(',')[0]?.trim() || item.display_name;
    const secondary =
      [item.address?.suburb, cityPart, item.address?.state]
        .filter((p): p is string => Boolean(p && p !== label))
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .join(', ') || 'Chile';

    return {
      id: String(item.place_id),
      label,
      secondary,
      lat: Number(item.lat),
      lng: Number(item.lon),
    };
  });
}

export async function reverseGeocode(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<string> {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
      addressdetails: '1',
      'accept-language': 'es',
    });

    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      { signal }
    );
    if (res.ok) {
      const data = (await res.json()) as NominatimItem;
      const road = [data.address?.road, data.address?.house_number]
        .filter(Boolean)
        .join(' ')
        .trim();
      const commune =
        data.address?.suburb ??
        data.address?.city ??
        data.address?.town ??
        data.address?.municipality;

      const composed = [road, commune].filter(Boolean).join(', ');
      if (composed) return composed;
      if (data.display_name) {
        return data.display_name.split(',').slice(0, 3).join(',').trim();
      }
    }
  } catch {
    // Return coordinate fallback cleanly
  }

  return `Ubicación (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}
