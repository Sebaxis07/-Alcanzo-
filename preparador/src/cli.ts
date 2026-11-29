import path from 'node:path';
import { prepareAntofagastaGtfs, writePreparedFiles } from './buildCity';

async function main() {
  const zipArg = process.argv[2] ?? 'antofagasta.zip';
  const outArg = process.argv[3] ?? 'datos/antofagasta';

  const zipPath = path.resolve(process.cwd(), zipArg);
  const outDir = path.resolve(process.cwd(), outArg);
  const publicDir = path.resolve(process.cwd(), 'public', outArg);

  const t0 = performance.now();
  console.log(`Preparando GTFS desde: ${zipPath}`);

  const result = await prepareAntofagastaGtfs(zipPath);
  const sizes = await writePreparedFiles(result, outDir, publicDir);
  const elapsedMs = Math.round(performance.now() - t0);

  const s = result.stats;
  console.log('\n=== Resumen GTFS validado ===');
  console.log(`Vigencia:                   ${s.validity.from} a ${s.validity.to}`);
  console.log(`Recorridos (con variantes): ${s.routesCount}`);
  console.log(`Paraderos:                  ${s.stopsCount}`);
  console.log(
    `Viajes:                     ${s.tripsTotal} (L: ${s.tripsByService.L}, S: ${s.tripsByService.S}, D: ${s.tripsByService.D})`
  );
  console.log(`Filas stop_times:           ${s.stopTimesRows}`);
  console.log(`Secuencias únicas:          ${s.uniqueStopSequences}`);
  console.log(`Paraderos repetidos/viaje:  ${s.repeatedStopsInTrip}`);
  console.log(`Pares con adelantamiento:   ${s.overtakingPairs}`);
  console.log(`Horas aprox (timepoint=0):  ${s.approximateTimepointPct}%`);
  console.log(`Viajes sin trazado:         ${s.tripsWithoutShape}`);
  console.log(
    `Grupos FIFO por servicio:   L: ${s.fifoGroupsByService.L}, S: ${s.fifoGroupsByService.S}, D: ${s.fifoGroupsByService.D}`
  );
  console.log(`Perfiles únicos:            ${s.uniqueProfiles}`);
  console.log(
    `Caminatas (<=300 m):        ${s.footpathEdges} conexiones (${s.isolatedStops} paraderos aislados)`
  );
  console.log('\n=== Archivos generados ===');
  console.log(`ciudad.json:   ${(sizes.cityBytes / 1024).toFixed(1)} KB`);
  console.log(`trazados.json: ${(sizes.shapesBytes / 1024).toFixed(1)} KB`);
  console.log(`config.json:   ${(sizes.configBytes / 1024).toFixed(1)} KB`);
  console.log(`Tiempo total:  ${elapsedMs} ms`);
}

main().catch((err) => {
  console.error('Error al preparar GTFS:', err);
  process.exit(1);
});
