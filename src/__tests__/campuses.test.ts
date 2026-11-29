import { describe, expect, it } from 'vitest';
import { CAMPUSES, CITIES, getCampusesByCityId } from '../data/campuses';

describe('Catálogo de ciudades y sedes', () => {
  it('contiene exactamente las 20 ciudades en orden de norte a sur', () => {
    expect(CITIES.map((c) => c.name)).toEqual([
      'Arica',
      'Iquique',
      'Calama',
      'Antofagasta',
      'Copiapó',
      'La Serena',
      'Valparaíso',
      'Santiago',
      'Rancagua',
      'Curicó',
      'Talca',
      'Chillán',
      'Concepción',
      'Los Ángeles',
      'Temuco',
      'Valdivia',
      'Osorno',
      'Puerto Montt',
      'Coyhaique',
      'Punta Arenas',
    ]);
  });

  it('muestra 8 sedes en Santiago, 2 en Concepción y 1 en cada ciudad restante', () => {
    expect(getCampusesByCityId('santiago')).toHaveLength(8);
    expect(getCampusesByCityId('concepcion')).toHaveLength(2);
    expect(CAMPUSES).toHaveLength(28);

    const otherCities = CITIES.filter(
      (c) => c.id !== 'santiago' && c.id !== 'concepcion'
    );
    for (const city of otherCities) {
      expect(getCampusesByCityId(city.id)).toHaveLength(1);
    }
  });

  it('habilita micros solo en Antofagasta y marca el resto como Micros próximamente', () => {
    const enabled = CITIES.filter((c) => c.hasBusData);
    expect(enabled.map((c) => c.id)).toEqual(['antofagasta']);
  });
});
