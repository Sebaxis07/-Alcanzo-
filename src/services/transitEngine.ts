import { buildCityIndex, type CityIndex } from '../../motor/src/indexCity';
import { plan } from '../../motor/src/plan';
import type {
  CityConfig,
  CityData,
  Journey,
  Query,
  ShapesData,
} from '../../motor/src/types';
import type {
  WorkerRequest,
  WorkerResponse,
} from '../../worker/src/routerWorker';

interface LoadedCityBundle {
  city: CityData;
  config: CityConfig;
  index: CityIndex;
}

let bundlePromise: Promise<LoadedCityBundle> | null = null;
let shapesPromise: Promise<ShapesData> | null = null;

let workerInstance: Worker | null = null;
let workerReadyPromise: Promise<void> | null = null;
let reqId = 1;
const pending = new Map<
  number,
  {
    resolve: (res: WorkerResponse) => void;
    reject: (err: Error) => void;
  }
>();

function sendWorkerMessage(msg: WorkerRequest): Promise<WorkerResponse> {
  return new Promise((resolve, reject) => {
    if (!workerInstance) {
      reject(new Error('Worker no disponible'));
      return;
    }
    pending.set(msg.id, { resolve, reject });
    workerInstance.postMessage(msg);
  });
}

async function ensureWorker(city: CityData, config: CityConfig): Promise<boolean> {
  if (typeof Worker === 'undefined') return false;

  if (!workerInstance) {
    try {
      workerInstance = new Worker(
        new URL('../../worker/src/routerWorker.ts', import.meta.url),
        { type: 'module' }
      );
      workerInstance.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const data = event.data;
        const entry = pending.get(data.id);
        if (!entry) return;
        pending.delete(data.id);
        if (data.type === 'error') {
          entry.reject(new Error(data.message));
        } else {
          entry.resolve(data);
        }
      };
      workerInstance.onerror = () => {
        workerInstance = null;
        workerReadyPromise = null;
      };
    } catch {
      return false;
    }
  }

  if (!workerReadyPromise) {
    const id = reqId++;
    workerReadyPromise = sendWorkerMessage({
      id,
      type: 'init',
      city,
      config,
    }).then(() => undefined);
  }

  try {
    await workerReadyPromise;
    return true;
  } catch {
    workerInstance = null;
    workerReadyPromise = null;
    return false;
  }
}

export function loadAntofagastaBundle(): Promise<LoadedCityBundle> {
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const [cityRes, configRes] = await Promise.all([
        fetch('/datos/antofagasta/ciudad.json'),
        fetch('/datos/antofagasta/config.json'),
      ]);
      if (!cityRes.ok || !configRes.ok) {
        throw new Error('No se pudieron cargar los datos de micros de Antofagasta.');
      }
      const [city, config] = (await Promise.all([
        cityRes.json(),
        configRes.json(),
      ])) as [CityData, CityConfig];
      const index = buildCityIndex(city);
      return { city, config, index };
    })();
  }
  return bundlePromise;
}

export function loadAntofagastaShapes(): Promise<ShapesData> {
  if (!shapesPromise) {
    shapesPromise = fetch('/datos/antofagasta/trazados.json').then(async (res) => {
      if (!res.ok) {
        throw new Error('No se pudieron cargar los trazados.');
      }
      return (await res.json()) as ShapesData;
    });
  }
  return shapesPromise;
}

export async function planTransitTrip(
  query: Query
): Promise<{ journeys: Journey[]; elapsedMs: number; config: CityConfig }> {
  const bundle = await loadAntofagastaBundle();
  const hasWorker = await ensureWorker(bundle.city, bundle.config);

  if (hasWorker && workerInstance) {
    const id = reqId++;
    const resp = await sendWorkerMessage({ id, type: 'plan', query });
    if (resp.type === 'result') {
      return {
        journeys: resp.journeys,
        elapsedMs: resp.elapsedMs,
        config: bundle.config,
      };
    }
  }

  const t0 = performance.now();
  const journeys = plan(bundle.index, query, bundle.config);
  const elapsedMs = Math.round(performance.now() - t0);
  return { journeys, elapsedMs, config: bundle.config };
}
