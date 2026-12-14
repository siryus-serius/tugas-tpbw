import { useEffect } from 'react';
import L from 'leaflet';
import { CircleMarker, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { FACILITY_TYPES, ROUTE_COLOR } from '../../config/constants';

const startIcon = L.divIcon({ className: '', html: '<span class="route-start"></span>', iconSize: [18, 18], iconAnchor: [9, 9] });

/** Garis rute jalan aktif + titik awal/tujuan; peta otomatis menyesuaikan ke seluruh rute. */
export default function RouteLayer({ route, stepFocus }) {
  const map = useMap();
  const coords = route.result?.coords;
  const to = [route.to.lat, route.to.lon];

  useEffect(() => {
    const pts = coords ?? (route.from ? [route.from, to] : [to]);
    map.closePopup();
    // Sisakan ruang untuk panel rute (kanan di desktop, bawah di HP)
    const narrow = map.getSize().x < 820;
    const pad = narrow ? { paddingTopLeft: [40, 70], paddingBottomRight: [40, map.getSize().y * 0.5] } : { paddingTopLeft: [60, 70], paddingBottomRight: [380, 110] };
    if (pts.length > 1) map.flyToBounds(L.latLngBounds(pts), { ...pad, maxZoom: 16, duration: 0.8 });
    else map.flyTo(pts[0], 15, { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coords, map]);

  useEffect(() => {
    if (stepFocus) map.flyTo(stepFocus, Math.max(map.getZoom(), 16), { duration: 0.5 });
  }, [stepFocus, map]);

  const color = FACILITY_TYPES[route.to.kind]?.color ?? ROUTE_COLOR;
  return (
    <>
      {coords ? (
        <>
          <Polyline positions={coords} pathOptions={{ color: '#fff', weight: 9, opacity: 0.85 }} interactive={false} />
          <Polyline positions={coords} pathOptions={{ color: ROUTE_COLOR, weight: 5, opacity: 0.95 }} interactive={false} />
        </>
      ) : (
        route.from && (
          <Polyline
            positions={[route.from, to]}
            pathOptions={{ color: ROUTE_COLOR, weight: 3, dashArray: '6 8', opacity: 0.8 }}
            interactive={false}
          />
        )
      )}
      {route.from && (
        <Marker position={route.from} icon={startIcon} interactive>
          <Tooltip direction="top">{route.fromKind === 'me' ? 'Lokasi saya' : 'Titik longsor (awal)'}</Tooltip>
        </Marker>
      )}
      <CircleMarker center={to} radius={16} pathOptions={{ color, weight: 3, fillOpacity: 0.12 }} interactive={false} />
      {stepFocus && <CircleMarker center={stepFocus} radius={8} pathOptions={{ color: ROUTE_COLOR, weight: 3, fillColor: '#fff', fillOpacity: 1 }} />}
    </>
  );
}
