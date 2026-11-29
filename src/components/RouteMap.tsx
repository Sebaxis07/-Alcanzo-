import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, Map as MapIcon, Navigation, WifiOff } from 'lucide-react';
import { flatDistanceMeters } from '../../motor/src/geometry';
import type { BusLeg, Journey, Point, ShapesData } from '../../motor/src/types';
import type { GuidePhase } from '../../guia/src/guideMachine';
import { fetchWalkingRoute } from '../services/walkingRoute';
import type { LiveBusVehicle } from '../services/liveBuses';

interface RouteMapProps {
  journey: Journey;
  shapes: ShapesData;
  stopCoords: Map<string, Point>;
  userPosition?: Point | null;
  isOnline: boolean;
  heightClass?: string;
  /** Índice del tramo actual en la guía paso a paso */
  activeLegIndex?: number;
  /** Fase actual de la guía para enfocar la cámara sin perder al usuario */
  guidePhase?: GuidePhase;
  /** Vehículos (en vivo o estimados) a renderizar sobre el trazado */
  liveBuses?: LiveBusVehicle[];
  /** Inicia enfocando el tramo activo en vez de toda la ruta */
  focusActiveLeg?: boolean;
  /** Muestra botones flotantes para alternar enfoque y centrar en GPS */
  showFocusControls?: boolean;
  /** Clases opcionales de contenedor (bordes/radio) */
  containerClassName?: string;
}

function findClosestIdx(pts: [number, number][], target: Point): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = flatDistanceMeters(pts[i][0], pts[i][1], target.lat, target.lon);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Recorta el trazado completo de la línea para mostrar solo el tramo real
 * entre el paradero de subida y el paradero de bajada.
 */
function sliceBusShape(
  shapePts: [number, number][],
  boardPt?: Point,
  alightPt?: Point
): [number, number][] {
  if (!boardPt || !alightPt || shapePts.length < 2) return shapePts;
  const startIdx = findClosestIdx(shapePts, boardPt);
  const endIdx = findClosestIdx(shapePts, alightPt);
  if (startIdx === endIdx) return shapePts;
  const from = Math.min(startIdx, endIdx);
  const to = Math.max(startIdx, endIdx);
  const sliced = shapePts.slice(from, to + 1);
  return sliced.length >= 2 ? sliced : shapePts;
}

export function RouteMap({
  journey,
  shapes,
  stopCoords,
  userPosition,
  isOnline,
  heightClass = 'h-[220px]',
  activeLegIndex,
  guidePhase,
  liveBuses = [],
  focusActiveLeg = false,
  showFocusControls = false,
  containerClassName = 'rounded-2xl border-2 border-[#CFD7E2]',
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const busLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const userDraggedRef = useRef(false);
  const allBoundsRef = useRef<[number, number][]>([]);
  const activeBoundsRef = useRef<[number, number][]>([]);

  const [walkPaths, setWalkPaths] = useState<Record<number, [number, number][]>>(
    {}
  );
  const [viewMode, setViewMode] = useState<'step' | 'full'>(
    focusActiveLeg && activeLegIndex !== undefined ? 'step' : 'full'
  );

  // Obtener trazados peatonales reales por calles (OSRM) para los tramos a pie
  useEffect(() => {
    setWalkPaths({});
    if (!isOnline) return;

    let cancelled = false;

    journey.legs.forEach((leg, idx) => {
      if (leg.kind !== 'walk') return;
      fetchWalkingRoute(leg.from, leg.to, { isOnline }).then((res) => {
        if (cancelled) return;
        if (res.coordinates.length >= 2) {
          setWalkPaths((prev) => ({ ...prev, [idx]: res.coordinates }));
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [journey, isOnline]);

  // Reiniciar estado de arrastre manual al cambiar de fase o tramo
  useEffect(() => {
    userDraggedRef.current = false;
  }, [activeLegIndex, guidePhase, journey]);

  // Inicializar instancia Leaflet una vez mientras haya conexión
  useEffect(() => {
    if (!isOnline || !containerRef.current) return;

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    map.on('dragstart', () => {
      userDraggedRef.current = true;
    });

    routeLayerRef.current = L.layerGroup().addTo(map);
    busLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const el = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      observer.observe(el);
    }

    return () => {
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      busLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, [isOnline]);

  // 1) Dibujar tramos y marcadores (sin pelear con la cámara en cada tick GPS)
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!isOnline || !map || !layer) return;

    layer.clearLayers();

    const allBounds: [number, number][] = [];
    const activeBounds: [number, number][] = [];
    const hasActive = typeof activeLegIndex === 'number';

    journey.legs.forEach((leg, idx) => {
      const isActive = !hasActive || idx === activeLegIndex;
      const isCompleted = hasActive && idx < activeLegIndex;
      const opacity = isActive ? 0.96 : isCompleted ? 0.35 : 0.55;

      if (leg.kind === 'walk') {
        const pts: [number, number][] = walkPaths[idx] ?? [
          [leg.from.lat, leg.from.lon],
          [leg.to.lat, leg.to.lon],
        ];
        allBounds.push(...pts);
        if (isActive) activeBounds.push(...pts);

        L.polyline(pts, {
          color: isActive ? '#D61F2C' : '#526071',
          weight: isActive ? 5 : 3.5,
          dashArray: '6 8',
          lineCap: 'round',
          lineJoin: 'round',
          opacity,
        }).addTo(layer);

        if (idx === 0) {
          L.circleMarker(pts[0], {
            radius: 6,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#18202C',
            fillOpacity: isActive ? 1 : 0.7,
          })
            .bindTooltip('Inicio')
            .addTo(layer);
        }

        if (idx === journey.legs.length - 1) {
          L.circleMarker(pts[pts.length - 1], {
            radius: 7,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#16A34A',
            fillOpacity: 1,
          })
            .bindTooltip('Destino')
            .addTo(layer);
        }
      } else {
        const busLeg = leg as BusLeg;
        const boardPt = stopCoords.get(busLeg.boardStop);
        const alightPt = stopCoords.get(busLeg.alightStop);
        const rawShape = shapes[busLeg.shapeId];
        const fallbackPts: [number, number][] = busLeg.stops
          .map((id) => stopCoords.get(id))
          .filter((p): p is Point => Boolean(p))
          .map((p) => [p.lat, p.lon]);

        const polyPts =
          rawShape && rawShape.length >= 2
            ? sliceBusShape(rawShape, boardPt, alightPt)
            : fallbackPts;

        if (polyPts.length >= 2) {
          allBounds.push(...polyPts);
          if (isActive) activeBounds.push(...polyPts);
          L.polyline(polyPts, {
            color: busLeg.routeColor || '#D61F2C',
            weight: isActive ? 6 : 4,
            opacity,
          }).addTo(layer);
        }

        if (boardPt) {
          if (isActive) activeBounds.push([boardPt.lat, boardPt.lon]);
          L.circleMarker([boardPt.lat, boardPt.lon], {
            radius: isActive ? 8 : 6,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#D61F2C',
            fillOpacity: isActive ? 1 : 0.75,
          })
            .bindTooltip(`Subir ${busLeg.route}: ${busLeg.boardStopName}`)
            .addTo(layer);
        }

        if (alightPt) {
          if (isActive) activeBounds.push([alightPt.lat, alightPt.lon]);
          L.circleMarker([alightPt.lat, alightPt.lon], {
            radius: isActive ? 8 : 6,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#18202C',
            fillOpacity: isActive ? 1 : 0.75,
          })
            .bindTooltip(`Bajar ${busLeg.route}: ${busLeg.alightStopName}`)
            .addTo(layer);
        }
      }
    });

    allBoundsRef.current = allBounds;
    activeBoundsRef.current = activeBounds;
  }, [isOnline, journey, shapes, stopCoords, activeLegIndex, walkPaths]);

  // 2) Enfoque de cámara dedicado según fase (sin ser interrumpido por ResizeObserver)
  useEffect(() => {
    const map = mapRef.current;
    if (!isOnline || !map || userDraggedRef.current) return;

    map.invalidateSize({ animate: false });

    const hasActive = typeof activeLegIndex === 'number';
    const currentLeg = hasActive ? journey.legs[activeLegIndex] : undefined;

    if (viewMode === 'step' && hasActive) {
      // En espera en el paradero: quedarse fijo justo en el paradero (zoom 17)
      if (guidePhase === 'waiting' && currentLeg?.kind === 'bus') {
        const boardPt = stopCoords.get(currentLeg.boardStop);
        if (boardPt) {
          if (
            userPosition &&
            flatDistanceMeters(
              userPosition.lat,
              userPosition.lon,
              boardPt.lat,
              boardPt.lon
            ) <= 450
          ) {
            map.fitBounds(
              L.latLngBounds([
                [boardPt.lat, boardPt.lon],
                [userPosition.lat, userPosition.lon],
              ]),
              { padding: [52, 52], maxZoom: 17, animate: false }
            );
          } else {
            map.setView([boardPt.lat, boardPt.lon], 17, { animate: false });
          }
          return;
        }
      }

      // Al prepararse para bajar: zoom cercano al paradero de bajada
      if (guidePhase === 'prepare_alight' && currentLeg?.kind === 'bus') {
        const alightPt = stopCoords.get(currentLeg.alightStop);
        if (alightPt) {
          map.setView([alightPt.lat, alightPt.lon], 17, { animate: false });
          return;
        }
      }

      // A bordo con GPS activo: seguir al usuario de cerca
      if (guidePhase === 'on_board' && userPosition) {
        map.setView([userPosition.lat, userPosition.lon], 16, {
          animate: false,
        });
        return;
      }

      // Caminata o tramo activo
      if (activeBoundsRef.current.length > 0) {
        const stepBounds = [...activeBoundsRef.current];
        if (userPosition && currentLeg?.kind === 'walk') {
          const distToWalk = flatDistanceMeters(
            userPosition.lat,
            userPosition.lon,
            currentLeg.to.lat,
            currentLeg.to.lon
          );
          if (distToWalk <= 1200) {
            stepBounds.push([userPosition.lat, userPosition.lon]);
          }
        }
        map.fitBounds(L.latLngBounds(stepBounds), {
          padding: [40, 40],
          maxZoom: 17,
          animate: false,
        });
        return;
      }
    }

    if (allBoundsRef.current.length > 0) {
      map.fitBounds(L.latLngBounds(allBoundsRef.current), {
        padding: [24, 24],
        animate: false,
      });
    } else {
      map.setView([-23.55977, -70.39928], 13, { animate: false });
    }
  }, [
    isOnline,
    journey,
    stopCoords,
    activeLegIndex,
    guidePhase,
    viewMode,
    walkPaths,
    userPosition,
  ]);

  // 3) Marcadores de micros (en vivo o estimadas) sobre el trazado
  useEffect(() => {
    const busLayer = busLayerRef.current;
    if (!mapRef.current || !busLayer) return;

    busLayer.clearLayers();
    if (!liveBuses || liveBuses.length === 0) return;

    for (const bus of liveBuses) {
      const isRealtime = bus.source === 'realtime';
      const statusLabel = isRealtime
        ? 'En vivo (GPS)'
        : bus.etaMinutes && bus.etaMinutes > 0
          ? `Estimada · ~${bus.etaMinutes} min`
          : 'Estimada según horario';

      const icon = L.divIcon({
        className: 'custom-pin-wrapper',
        html: `
          <div style="
            display:inline-flex;
            align-items:center;
            gap:4px;
            padding:3px 8px;
            border-radius:999px;
            background:${bus.routeColor || '#D61F2C'};
            color:#FFFFFF;
            font-weight:800;
            font-size:11px;
            line-height:1;
            border:2px solid #FFFFFF;
            box-shadow:0 3px 10px rgba(24,32,44,0.32);
            white-space:nowrap;
            transform:translate(-50%,-50%);
          ">
            <span style="
              width:6px;
              height:6px;
              border-radius:999px;
              background:${isRealtime ? '#4ADE80' : '#FDE68A'};
              display:inline-block;
            "></span>
            <span>🚌 ${bus.route}</span>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      L.marker([bus.lat, bus.lon], { icon })
        .bindTooltip(`Micro ${bus.route} · ${statusLabel}`, {
          direction: 'top',
          offset: [0, -14],
        })
        .addTo(busLayer);
    }
  }, [liveBuses]);

  // 4) Marcador de posición GPS del usuario con halo
  useEffect(() => {
    const userLayer = userLayerRef.current;
    if (!mapRef.current || !userLayer) return;

    userLayer.clearLayers();
    if (!userPosition) return;

    L.circleMarker([userPosition.lat, userPosition.lon], {
      radius: 16,
      stroke: false,
      fillColor: '#2563EB',
      fillOpacity: 0.2,
      interactive: false,
    }).addTo(userLayer);

    L.circleMarker([userPosition.lat, userPosition.lon], {
      radius: 7,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#2563EB',
      fillOpacity: 1,
    })
      .bindTooltip('Tu ubicación')
      .addTo(userLayer);
  }, [userPosition]);

  const handleToggleViewMode = () => {
    userDraggedRef.current = false;
    setViewMode((prev) => (prev === 'step' ? 'full' : 'step'));
  };

  const handleCenterOnUser = () => {
    if (!mapRef.current || !userPosition) return;
    userDraggedRef.current = false;
    mapRef.current.setView([userPosition.lat, userPosition.lon], 17, {
      animate: true,
    });
  };

  if (!isOnline) {
    return (
      <div
        className={`${heightClass} w-full ${containerClassName} bg-[#E8EDF3] flex flex-col items-center justify-center p-4 text-center gap-1.5`}
      >
        <WifiOff className="w-5 h-5 text-[#B45309]" />
        <p className="text-xs font-bold text-[#18202C]">Mapa sin conexión</p>
        <p className="text-[11px] text-[#526071] max-w-[260px]">
          El recorrido y los pasos siguen activos offline; el mapa base necesita internet.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative ${heightClass} w-full overflow-hidden bg-[#E6EBF1] ${containerClassName}`}
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Mapa del recorrido"
      />

      {showFocusControls && (
        <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2 pointer-events-none">
          {typeof activeLegIndex === 'number' && (
            <button
              type="button"
              onClick={handleToggleViewMode}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur-sm border-2 border-[#D3DAE3] shadow-sm text-[11px] font-extrabold text-[#18202C] hover:bg-white active:translate-y-px cursor-pointer"
              aria-label={
                viewMode === 'step'
                  ? 'Ver toda la ruta en el mapa'
                  : 'Enfocar paso actual en el mapa'
              }
            >
              {viewMode === 'step' ? (
                <>
                  <MapIcon className="w-3.5 h-3.5 text-[#526071]" />
                  <span>Toda la ruta</span>
                </>
              ) : (
                <>
                  <Navigation className="w-3.5 h-3.5 text-[#D61F2C]" />
                  <span>Paso actual</span>
                </>
              )}
            </button>
          )}

          {userPosition && (
            <button
              type="button"
              onClick={handleCenterOnUser}
              className="pointer-events-auto inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/95 backdrop-blur-sm border-2 border-[#D3DAE3] shadow-sm text-[#2563EB] hover:bg-white active:translate-y-px cursor-pointer"
              aria-label="Centrar en mi ubicación"
              title="Centrar en mi ubicación"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
