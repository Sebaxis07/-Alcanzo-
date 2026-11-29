import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { WifiOff, MapPin } from 'lucide-react';
import type { Coordinates } from '../types/app';

interface DraggableMapProps {
  homeCoords: Coordinates;
  campusCoords?: Coordinates;
  campusName?: string;
  isOnline: boolean;
  onMoveHome: (coords: Coordinates) => void;
}

function createHomeIcon(): L.DivIcon {
  return L.divIcon({
    className: 'custom-pin-wrapper',
    iconSize: [38, 46],
    iconAnchor: [19, 44],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 6px 8px rgba(24,32,44,0.28));">
        <div style="width:34px;height:34px;border-radius:14px;background:#D61F2C;border:3px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-weight:800;font-size:15px;">
          ⌂
        </div>
        <div style="width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:10px solid #D61F2C;margin-top:-2px;"></div>
      </div>
    `,
  });
}

function createCampusIcon(): L.DivIcon {
  return L.divIcon({
    className: 'custom-pin-wrapper',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `
      <div style="width:28px;height:28px;border-radius:10px;background:#18202C;border:2.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-weight:700;font-size:11px;box-shadow:0 4px 10px rgba(24,32,44,0.28);">
        S
      </div>
    `,
  });
}

export function DraggableMap({
  homeCoords,
  campusCoords,
  campusName,
  isOnline,
  onMoveHome,
}: DraggableMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onMoveHomeRef = useRef(onMoveHome);
  onMoveHomeRef.current = onMoveHome;

  useEffect(() => {
    if (!isOnline || !containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [homeCoords.lat, homeCoords.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    if (campusCoords) {
      const campusMarker = L.marker([campusCoords.lat, campusCoords.lng], {
        icon: createCampusIcon(),
        interactive: true,
      }).addTo(map);
      if (campusName) {
        campusMarker.bindTooltip(campusName, { direction: 'top' });
      }
    }

    const homeMarker = L.marker([homeCoords.lat, homeCoords.lng], {
      draggable: true,
      icon: createHomeIcon(),
    }).addTo(map);

    homeMarker.on('dragend', () => {
      const pos = homeMarker.getLatLng();
      onMoveHomeRef.current({ lat: pos.lat, lng: pos.lng });
    });

    map.on('click', (event: L.LeafletMouseEvent) => {
      homeMarker.setLatLng(event.latlng);
      onMoveHomeRef.current({ lat: event.latlng.lat, lng: event.latlng.lng });
    });

    mapRef.current = map;
    markerRef.current = homeMarker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [isOnline]);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    const current = markerRef.current.getLatLng();
    const moved =
      Math.abs(current.lat - homeCoords.lat) > 0.00001 ||
      Math.abs(current.lng - homeCoords.lng) > 0.00001;
    if (moved) {
      markerRef.current.setLatLng([homeCoords.lat, homeCoords.lng]);
      mapRef.current.panTo([homeCoords.lat, homeCoords.lng], { animate: true });
    }
  }, [homeCoords.lat, homeCoords.lng]);

  if (!isOnline) {
    return (
      <div className="h-[220px] w-full rounded-2xl border-2 border-[#DCE2EA] bg-[#E8EDF3] flex flex-col items-center justify-center p-5 text-center gap-2">
        <div className="w-11 h-11 rounded-2xl bg-white border-2 border-[#D3DAE3] flex items-center justify-center text-[#B45309]">
          <WifiOff className="w-5 h-5" />
        </div>
        <p className="text-sm font-bold text-[#18202C]">
          Mapa no disponible sin conexión
        </p>
        <p className="text-xs text-[#526071] max-w-[260px]">
          Tus coordenadas ({homeCoords.lat.toFixed(4)}, {homeCoords.lng.toFixed(4)}) siguen guardadas. Conéctate para ajustar el pin en el mapa.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[230px] lg:h-[360px] w-full rounded-2xl overflow-hidden border-2 border-[#CFD7E2] shadow-inner bg-[#E6EBF1]">
      <div ref={containerRef} className="h-full w-full" aria-label="Mapa para ajustar tu casa" />
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-[400] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/95 border border-[#D8DEE6] shadow-sm text-[11px] font-semibold text-[#18202C]">
        <MapPin className="w-3.5 h-3.5 text-[#D61F2C]" />
        <span>Arrastra el pin o toca el mapa</span>
      </div>
    </div>
  );
}
