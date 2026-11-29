import { buildCityIndex, type CityIndex } from '../../motor/src/indexCity';
import { plan } from '../../motor/src/plan';
import type { CityConfig, CityData, Journey, Query } from '../../motor/src/types';

export type WorkerRequest =
  | { id: number; type: 'init'; city: CityData; config: CityConfig }
  | { id: number; type: 'plan'; query: Query };

export type WorkerResponse =
  | { id: number; type: 'ready' }
  | { id: number; type: 'result'; journeys: Journey[]; elapsedMs: number }
  | { id: number; type: 'error'; message: string };

let cityIndex: CityIndex | null = null;
let cityConfig: CityConfig | undefined;

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'init') {
      cityIndex = buildCityIndex(msg.city);
      cityConfig = msg.config;
      const resp: WorkerResponse = { id: msg.id, type: 'ready' };
      self.postMessage(resp);
      return;
    }

    if (msg.type === 'plan') {
      if (!cityIndex) {
        const resp: WorkerResponse = {
          id: msg.id,
          type: 'error',
          message: 'El motor de micros aún no ha sido inicializado.',
        };
        self.postMessage(resp);
        return;
      }

      const t0 = performance.now();
      const journeys = plan(cityIndex, msg.query, cityConfig);
      const elapsedMs = Math.round(performance.now() - t0);

      const resp: WorkerResponse = {
        id: msg.id,
        type: 'result',
        journeys,
        elapsedMs,
      };
      self.postMessage(resp);
    }
  } catch (err) {
    const resp: WorkerResponse = {
      id: msg.id,
      type: 'error',
      message: err instanceof Error ? err.message : 'Error en motor de rutas',
    };
    self.postMessage(resp);
  }
};
