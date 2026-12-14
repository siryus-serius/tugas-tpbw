import { FACILITY_TYPES } from '../../config/constants';
import { googleMapsUrl } from '../../services/routeApi';

const fmtKm = (km) =>
  km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('id-ID', { maximumFractionDigits: 1 })} km`;

/** Panel navigasi di atas peta: ringkasan rute + petunjuk belokan langkah demi langkah. */
export default function RoutePanel({ route, onClose, onStep, onRetry }) {
  if (!route) return null;
  const t = FACILITY_TYPES[route.to.kind];
  const { status, result } = route;
  const fromLabel = route.fromKind !== 'me' ? `lokasi longsor ${route.eventLabel}` : 'lokasi Anda';

  return (
    <aside className="route-panel" aria-live="polite">
      <header>
        <div>
          <p className="eyebrow" style={{ color: t?.color }}>
            Navigasi ke {t?.label.toLowerCase()}
          </p>
          <h3>{route.to.nama}</h3>
          <p className="muted small">Dari {fromLabel}</p>
        </div>
        <button type="button" className="route-close" onClick={onClose} aria-label="Tutup rute">
          ×
        </button>
      </header>

      {status === 'loading' && <p className="small muted">Menghitung rute jalan…</p>}
      {status === 'error' && (
        <div className="small">
          <p className="route-error">Rute tidak bisa dihitung: {route.error}.</p>
          <p className="muted">Garis putus-putus = arah garis lurus. Coba lagi atau buka Google Maps.</p>
          <button type="button" className="btn-mini" onClick={onRetry}>
            Coba lagi
          </button>
        </div>
      )}
      {status === 'ok' && (
        <>
          <div className="route-summary">
            <span>
              <strong>{fmtKm(result.km)}</strong> lewat jalan
            </span>
            <span>
              ±<strong>{result.menit}</strong> menit (mobil, lalu lintas normal)
            </span>
          </div>
          <ol className="route-steps">
            {result.steps.map((s, i) => (
              <li key={i}>
                <button type="button" onClick={() => onStep(s.coord)}>
                  <span>{s.text}</span>
                  {s.km > 0 && <span className="muted small nowrap">{fmtKm(s.km)}</span>}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}

      <footer>
        <a className="btn-mini primary" href={googleMapsUrl(route.from, [route.to.lat, route.to.lon])} target="_blank" rel="noreferrer">
          Buka di Google Maps ↗
        </a>
        <span className="muted small">Rute: OSRM · © OpenStreetMap. Periksa kondisi jalan pascabencana.</span>
      </footer>
    </aside>
  );
}
