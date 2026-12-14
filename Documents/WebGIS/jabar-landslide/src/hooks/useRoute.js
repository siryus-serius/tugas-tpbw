import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchRoute } from '../services/routeApi';

const locate = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Browser tidak mendukung lokasi'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.latitude, p.coords.longitude]),
      (e) => reject(new Error(e.code === 1 ? 'Izin lokasi ditolak' : 'Lokasi tidak tersedia')),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

/**
 * State navigasi: satu rute aktif dari titik kejadian (atau lokasi pengguna) ke fasilitas.
 *   request({ eventNo, eventLabel, from: [lat,lon] | 'me', to: { nama, lat, lon, kind } })
 * route = { …request, from, status: 'loading'|'ok'|'error', result?, error? }
 */
export default function useRoute() {
  const [route, setRoute] = useState(null);
  const ctrl = useRef(null);

  const clear = useCallback(() => {
    ctrl.current?.abort();
    setRoute(null);
  }, []);

  const request = useCallback(async (req) => {
    ctrl.current?.abort();
    const ac = new AbortController();
    ctrl.current = ac;
    const to = [req.to.lat, req.to.lon];
    setRoute({ ...req, fromKind: req.from === 'me' ? 'me' : 'event', from: req.from === 'me' ? null : req.from, status: 'loading' });
    try {
      const from = req.from === 'me' ? await locate() : req.from;
      if (ac.signal.aborted) return;
      setRoute((r) => ({ ...r, from }));
      const result = await fetchRoute(from, to, { signal: ac.signal });
      setRoute((r) => (ac.signal.aborted ? r : { ...r, from, status: 'ok', result }));
    } catch (err) {
      if (ac.signal.aborted) return;
      setRoute((r) => ({ ...r, status: 'error', error: err.message }));
    }
  }, []);

  useEffect(() => () => ctrl.current?.abort(), []);
  return { route, request, clear };
}
