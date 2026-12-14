// Rute jalan dari OSRM (OpenStreetMap). Server demo publik: dipakai seperlunya (satu rute per klik).
import { OSRM_URL } from '../config/constants';

/**
 * Rute mobil dari `from` ke `to` ([lat, lon]).
 * → { coords: [[lat, lon], …], km, menit, steps: [{ text, km, coord }] }
 */
export async function fetchRoute(from, to, { signal } = {}) {
  const pts = [from, to].map(([lat, lon]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(';');
  const res = await fetch(`${OSRM_URL}/route/v1/driving/${pts}?overview=full&geometries=geojson&steps=true`, { signal });
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const j = await res.json();
  if (j.code !== 'Ok' || !j.routes?.length) throw new Error(j.message || 'Rute tidak ditemukan');
  const r = j.routes[0];
  return {
    coords: r.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
    km: r.distance / 1000,
    menit: Math.max(1, Math.round(r.duration / 60)),
    steps: r.legs.flatMap((leg) => leg.steps).map((s) => ({
      text: instruction(s),
      km: s.distance / 1000,
      coord: [s.maneuver.location[1], s.maneuver.location[0]],
    })),
  };
}

const MOD = {
  left: 'kiri',
  right: 'kanan',
  'slight left': 'serong kiri',
  'slight right': 'serong kanan',
  'sharp left': 'tajam ke kiri',
  'sharp right': 'tajam ke kanan',
  straight: 'lurus',
  uturn: 'putar balik',
};
const BEARING = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];
const bearingName = (deg) => BEARING[Math.round(deg / 45) % 8];

/** Langkah OSRM → kalimat petunjuk berbahasa Indonesia. */
export function instruction({ maneuver: m, name, ref }) {
  const road = name || ref ? ` ke ${name || ref}` : '';
  const on = name || ref ? ` di ${name || ref}` : '';
  const mod = MOD[m.modifier];
  switch (m.type) {
    case 'depart':
      return `Berangkat ke arah ${bearingName(m.bearing_after ?? 0)}${on}`;
    case 'arrive':
      return 'Tiba di tujuan';
    case 'roundabout':
    case 'rotary':
    case 'roundabout turn':
      return `Masuk bundaran, ambil jalan keluar ke-${m.exit ?? 1}${road}`;
    case 'exit roundabout':
    case 'exit rotary':
      return `Keluar bundaran${road}`;
    case 'fork':
      return `Di persimpangan, ambil jalur ${mod ?? ''}${road}`.replace('  ', ' ');
    case 'merge':
      return `Bergabung${road}`;
    case 'on ramp':
    case 'off ramp':
      return `Ambil jalur ${mod ?? ''}${road}`.replace('  ', ' ');
    case 'end of road':
      return `Di ujung jalan, belok ${mod ?? ''}${road}`.replace('  ', ' ');
    case 'continue':
    case 'new name':
      return m.modifier === 'straight' || !mod ? `Lanjut lurus${road}` : `Lanjut ${mod}${road}`;
    default:
      if (m.modifier === 'uturn') return `Putar balik${road}`;
      if (m.modifier === 'straight') return `Lurus terus${road}`;
      return `Belok ${mod ?? ''}${road}`.replace('  ', ' ');
  }
}

/** Tautan navigasi Google Maps (membuka aplikasi di HP). `from` null = lokasi pengguna saat ini. */
export function googleMapsUrl(from, to) {
  const q = new URLSearchParams({ api: '1', destination: `${to[0]},${to[1]}`, travelmode: 'driving' });
  if (from) q.set('origin', `${from[0]},${from[1]}`);
  return `https://www.google.com/maps/dir/?${q}`;
}
