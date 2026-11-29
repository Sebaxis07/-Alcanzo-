import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { WifiOff } from 'lucide-react';
import type { Point } from '../../motor/src/types';
import type { RouteStopItem } from '../services/routeExplorer';

interface LineMapProps {
  color: string;
  polyline: [lat: number, lon: number][];
  stops: RouteStopItem[];
  homePoint: Point;
  campusPoint: Point;
  isOnline: boolean;
  heightClass?: string;
}

export function LineMap({
  color,
  polyline,
  stops,
  homePoint,
  campusPoint,
  isOnline,
  heightClass = 'h-[240px] lg:h-[300px]',
}: LineMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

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

    const pts: [number, number][] =
      polyline.length >= 2
        ? polyline
        : stops.map((s) => [s.lat, s.lon] as [number, number]);

    if (pts.length >= 2) {
      L.polyline(pts, {
        color: color || '#D61F2C',
        weight: 5,
        opacity: 0.92,
      }).addTo(map);
    }

    // Paraderos del recorrido (resaltando los de inicio, fin, cerca de casa y sede)
    stops.forEach((st, idx) => {
      const isEndpoint = idx === 0 || idx === stops.length - 1;
      const isSpecial = st.nearHome || st.nearCampus || isEndpoint;
      L.circleMarker([st.lat, st.lon], {
        radius: isSpecial ? 6 : 3.5,
        color: '#FFFFFF',
        weight: isSpecial ? 2 : 1.5,
        fillColor: st.nearCampus
          ? '#18202C'
          : st.nearHome
            ? '#D61F2C'
            : color || '#D61F2C',
        fillOpacity: 1,
      })
        .bindTooltip(
          `${st.name} (${st.stopId})${
            st.nearCampus ? ' · Cerca de tu sede' : st.nearHome ? ' · Cerca de tu casa' : ''
          }`
        )
        .addTo(map);
    });

    // Referencia sutil de Casa y Sede
    L.circleMarker([homePoint.lat, homePoint.lon], {
      radius: 7,
      color: '#FFFFFF',
      weight: 2.5,
      fillColor: '#D61F2C',
      fillOpacity: 1,
    })
      .bindTooltip('Tu casa')
      .addTo(map);

    L.circleMarker([campusPoint.lat, campusPoint.lon], {
      radius: 7,
      color: '#FFFFFF',
      weight: 2.5,
      fillColor: '#18202C',
      fillOpacity: 1,
    })
      .bindTooltip('Tu sede')
      .addTo(map);

    if (pts.length > 0) {
      map.fitBounds(L.latLngBounds(pts), { padding: [22, 22] });
    } else {
      map.setView([campusPoint.lat, campusPoint.lon], 13);
    }

    return () => {
      map.remove();
    };
  }, [isOnline, color, polyline, stops, homePoint.lat, homePoint.lon, campusPoint.lat, campusPoint.lon]);

  if (!isOnline) {
    return (
      <div
        className={`${heightClass} w-full rounded-2xl border-2 border-[#DCE2EA] bg-[#E8EDF3] flex flex-col items-center justify-center p-4 text-center gap-1.5`}
      >
        <WifiOff className="w-5 h-5 text-[#B45309]" />
        <p className="text-xs font-bold text-[#18202C]">Mapa sin conexión</p>
        <p className="text-[11px] text-[#526071] max-w-[260px]">
          Los paraderos, frecuencias y horarios de referencia siguen disponibles offline.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`${heightClass} w-full rounded-2xl overflow-hidden border-2 border-[#CFD7E2] bg-[#E6EBF1]`}
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Mapa del recorrido de la micro"
      />
    </div>
  );
}
