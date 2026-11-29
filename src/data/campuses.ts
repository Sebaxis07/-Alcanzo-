import type { Campus, City } from '../types/app';

export const CITIES: City[] = [
  {
    id: 'arica',
    name: 'Arica',
    zone: 'Norte',
    order: 1,
    hasBusData: false,
    center: { lat: -18.4783, lng: -70.3126 },
  },
  {
    id: 'iquique',
    name: 'Iquique',
    zone: 'Norte',
    order: 2,
    hasBusData: false,
    center: { lat: -20.2307, lng: -70.1357 },
  },
  {
    id: 'calama',
    name: 'Calama',
    zone: 'Norte',
    order: 3,
    hasBusData: false,
    center: { lat: -22.4567, lng: -68.9237 },
  },
  {
    id: 'antofagasta',
    name: 'Antofagasta',
    zone: 'Norte',
    order: 4,
    hasBusData: true,
    center: { lat: -23.6509, lng: -70.3975 },
  },
  {
    id: 'copiapo',
    name: 'Copiapó',
    zone: 'Norte',
    order: 5,
    hasBusData: false,
    center: { lat: -27.3668, lng: -70.3322 },
  },
  {
    id: 'la-serena',
    name: 'La Serena',
    zone: 'Norte',
    order: 6,
    hasBusData: false,
    center: { lat: -29.9027, lng: -71.2519 },
  },
  {
    id: 'valparaiso',
    name: 'Valparaíso',
    zone: 'Norte',
    order: 7,
    hasBusData: false,
    center: { lat: -33.036, lng: -71.595 },
  },
  {
    id: 'santiago',
    name: 'Santiago',
    zone: 'Región Metropolitana',
    order: 8,
    hasBusData: false,
    center: { lat: -33.4489, lng: -70.6693 },
  },
  {
    id: 'rancagua',
    name: 'Rancagua',
    zone: 'Centro Sur',
    order: 9,
    hasBusData: false,
    center: { lat: -34.1708, lng: -70.7444 },
  },
  {
    id: 'curico',
    name: 'Curicó',
    zone: 'Centro Sur',
    order: 10,
    hasBusData: false,
    center: { lat: -34.9828, lng: -71.2394 },
  },
  {
    id: 'talca',
    name: 'Talca',
    zone: 'Centro Sur',
    order: 11,
    hasBusData: false,
    center: { lat: -35.4264, lng: -71.6554 },
  },
  {
    id: 'chillan',
    name: 'Chillán',
    zone: 'Centro Sur',
    order: 12,
    hasBusData: false,
    center: { lat: -36.6066, lng: -72.1034 },
  },
  {
    id: 'concepcion',
    name: 'Concepción',
    zone: 'Centro Sur',
    order: 13,
    hasBusData: false,
    center: { lat: -36.8201, lng: -73.0444 },
  },
  {
    id: 'los-angeles',
    name: 'Los Ángeles',
    zone: 'Centro Sur',
    order: 14,
    hasBusData: false,
    center: { lat: -37.4697, lng: -72.3537 },
  },
  {
    id: 'temuco',
    name: 'Temuco',
    zone: 'Sur y Austral',
    order: 15,
    hasBusData: false,
    center: { lat: -38.7359, lng: -72.5904 },
  },
  {
    id: 'valdivia',
    name: 'Valdivia',
    zone: 'Sur y Austral',
    order: 16,
    hasBusData: false,
    center: { lat: -39.8142, lng: -73.2459 },
  },
  {
    id: 'osorno',
    name: 'Osorno',
    zone: 'Sur y Austral',
    order: 17,
    hasBusData: false,
    center: { lat: -40.5739, lng: -73.1335 },
  },
  {
    id: 'puerto-montt',
    name: 'Puerto Montt',
    zone: 'Sur y Austral',
    order: 18,
    hasBusData: false,
    center: { lat: -41.4693, lng: -72.9424 },
  },
  {
    id: 'coyhaique',
    name: 'Coyhaique',
    zone: 'Sur y Austral',
    order: 19,
    hasBusData: false,
    center: { lat: -45.5712, lng: -72.0685 },
  },
  {
    id: 'punta-arenas',
    name: 'Punta Arenas',
    zone: 'Sur y Austral',
    order: 20,
    hasBusData: false,
    center: { lat: -53.1638, lng: -70.9171 },
  },
];

export const CAMPUSES: Campus[] = [
  // Norte
  {
    id: 'arica-sede',
    cityId: 'arica',
    name: 'Sede Arica',
    address: 'Av. Santa María 2190',
    coords: { lat: -18.4696, lng: -70.3037 },
  },
  {
    id: 'iquique-sede',
    cityId: 'iquique',
    name: 'Sede Iquique',
    address: 'Av. La Tirana 4310',
    coords: { lat: -20.2569, lng: -70.1258 },
  },
  {
    id: 'calama-sede',
    cityId: 'calama',
    name: 'Sede Calama',
    address: 'Av. Granaderos 3250',
    coords: { lat: -22.4445, lng: -68.9261 },
  },
  {
    id: 'antofagasta-sede',
    cityId: 'antofagasta',
    name: 'Sede Antofagasta',
    address: 'Av. Edmundo Pérez Zujovic 11092',
    coords: { lat: -23.55977, lng: -70.39928 },
  },
  {
    id: 'copiapo-sede',
    cityId: 'copiapo',
    name: 'Sede Copiapó',
    address: 'Yumbel 650',
    coords: { lat: -27.3679, lng: -70.3356 },
  },
  {
    id: 'la-serena-sede',
    cityId: 'la-serena',
    name: 'Sede La Serena',
    address: 'Av. Francisco de Aguirre 0389',
    coords: { lat: -29.9038, lng: -71.2581 },
  },
  {
    id: 'valparaiso-sede',
    cityId: 'valparaiso',
    name: 'Sede Valparaíso',
    address: 'Av. España 2250',
    coords: { lat: -33.0357, lng: -71.5944 },
  },

  // Región Metropolitana (8 sedes)
  {
    id: 'stgo-apoquindo',
    cityId: 'santiago',
    name: 'Apoquindo (Las Condes)',
    address: 'Apoquindo 7282',
    coords: { lat: -33.4087, lng: -70.5567 },
  },
  {
    id: 'stgo-maipu',
    cityId: 'santiago',
    name: 'Maipú',
    address: 'Av. Américo Vespucio 974',
    coords: { lat: -33.4956, lng: -70.7524 },
  },
  {
    id: 'stgo-renca',
    cityId: 'santiago',
    name: 'Renca',
    address: 'Bravo de Saravia 2980',
    coords: { lat: -33.3958, lng: -70.7031 },
  },
  {
    id: 'stgo-centro',
    cityId: 'santiago',
    name: 'Santiago Centro',
    address: 'Almirante Barroso 76',
    coords: { lat: -33.4457, lng: -70.6634 },
  },
  {
    id: 'stgo-sur',
    cityId: 'santiago',
    name: 'Santiago Sur',
    address: 'Av. Vicuña Mackenna 3864',
    coords: { lat: -33.4892, lng: -70.6195 },
  },
  {
    id: 'stgo-nunoa',
    cityId: 'santiago',
    name: 'Ñuñoa',
    address: 'Brown Norte 290',
    coords: { lat: -33.4552, lng: -70.5944 },
  },
  {
    id: 'stgo-la-granja',
    cityId: 'santiago',
    name: 'La Granja',
    address: 'Américo Vespucio 315',
    coords: { lat: -33.5419, lng: -70.6317 },
  },
  {
    id: 'stgo-puente-alto',
    cityId: 'santiago',
    name: 'Puente Alto',
    address: 'Av. Concha y Toro 2730',
    coords: { lat: -33.5988, lng: -70.5795 },
  },

  // Centro sur
  {
    id: 'rancagua-sede',
    cityId: 'rancagua',
    name: 'Sede Rancagua',
    address: 'Av. Nelson Pereira 2519',
    coords: { lat: -34.1726, lng: -70.7131 },
  },
  {
    id: 'curico-sede',
    cityId: 'curico',
    name: 'Sede Curicó',
    address: 'Av. Archipiélago Juan Fernández 2010',
    coords: { lat: -34.9854, lng: -71.2139 },
  },
  {
    id: 'talca-sede',
    cityId: 'talca',
    name: 'Sede Talca',
    address: 'Av. San Miguel 3496',
    coords: { lat: -35.4342, lng: -71.6177 },
  },
  {
    id: 'chillan-sede',
    cityId: 'chillan',
    name: 'Sede Chillán',
    address: 'Carretera Longitudinal Sur 441',
    coords: { lat: -36.5887, lng: -72.0942 },
  },
  // Concepción (2 sedes)
  {
    id: 'concepcion-talcahuano',
    cityId: 'concepcion',
    name: 'Concepción - Talcahuano',
    address: 'Autopista Concepción Talcahuano 7421',
    coords: { lat: -36.7916, lng: -73.0637 },
  },
  {
    id: 'concepcion-san-pedro',
    cityId: 'concepcion',
    name: 'San Pedro de la Paz',
    address: 'Los Mañíos 3925, camino a Coronel',
    coords: { lat: -36.8548, lng: -73.1165 },
  },
  {
    id: 'los-angeles-sede',
    cityId: 'los-angeles',
    name: 'Sede Los Ángeles',
    address: 'Av. Ricardo Vicuña 825',
    coords: { lat: -37.4728, lng: -72.3455 },
  },

  // Sur y austral
  {
    id: 'temuco-sede',
    cityId: 'temuco',
    name: 'Sede Temuco',
    address: 'Luis Durand 02150',
    coords: { lat: -38.7327, lng: -72.6251 },
  },
  {
    id: 'valdivia-sede',
    cityId: 'valdivia',
    name: 'Sede Valdivia',
    address: 'Av. Pedro Aguirre Cerda 2115, Las Ánimas',
    coords: { lat: -39.8056, lng: -73.2266 },
  },
  {
    id: 'osorno-sede',
    cityId: 'osorno',
    name: 'Sede Osorno',
    address: 'Av. René Soriano 2382',
    coords: { lat: -40.5831, lng: -73.1128 },
  },
  {
    id: 'puerto-montt-sede',
    cityId: 'puerto-montt',
    name: 'Sede Puerto Montt',
    address: 'Av. Padre Harter 125',
    coords: { lat: -41.4666, lng: -72.9482 },
  },
  {
    id: 'coyhaique-sede',
    cityId: 'coyhaique',
    name: 'Sede Coyhaique',
    address: 'Las Violetas 171',
    coords: { lat: -45.5754, lng: -72.0548 },
  },
  {
    id: 'punta-arenas-sede',
    cityId: 'punta-arenas',
    name: 'Sede Punta Arenas',
    address: 'Av. Bulnes Km 4 Norte',
    coords: { lat: -53.1288, lng: -70.8806 },
  },
];

export function getCityById(cityId: string | null | undefined): City | undefined {
  if (!cityId) return undefined;
  return CITIES.find((c) => c.id === cityId);
}

export function getCampusesByCityId(cityId: string | null | undefined): Campus[] {
  if (!cityId) return [];
  return CAMPUSES.filter((campus) => campus.cityId === cityId);
}

export function getCampusById(campusId: string | null | undefined): Campus | undefined {
  if (!campusId) return undefined;
  return CAMPUSES.find((campus) => campus.id === campusId);
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
