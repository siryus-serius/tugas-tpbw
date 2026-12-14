import { FACILITY_TYPES } from '../../config/constants';
import { googleMapsUrl } from '../../services/routeApi';

const km = (v) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
const distance = (f) => (f.jalan ? `${km(f.jalan.km)} km · ±${f.jalan.menit} mnt` : `${km(f.jarak_lurus_km)} km (garis lurus)`);

/**
 * Kartu tanggap darurat di popup kejadian: RS, puskesmas & kandidat titik evakuasi terdekat
 * (urut waktu tempuh jalan), masing-masing dengan tombol rute di peta dan tautan Google Maps.
 */
export default function EmergencyCard({ facilities, feature, onRoute }) {
  if (!facilities) return null;
  const p = feature.properties;
  const [lon, lat] = feature.geometry.coordinates;
  const here = [lat, lon];
  const route = (f, kind) =>
    onRoute?.({
      eventNo: p.no,
      eventLabel: `${p.kecamatan} (#${p.no})`,
      from: here,
      to: { nama: f.nama, lat: f.lat, lon: f.lon, kind },
    });

  return (
    <div className="emergency">
      <h3>Evakuasi &amp; layanan kesehatan terdekat</h3>
      {Object.entries(FACILITY_TYPES).map(([kind, t]) => {
        const list = facilities[kind] ?? [];
        return (
          <section key={kind}>
            <h4>
              <span className="fac-pin static" style={{ '--c': t.color }}>
                {t.glyph}
              </span>
              {t.label}
            </h4>
            {list.length ? (
              <ul>
                {list.map((f, i) => (
                  <li key={f.osm}>
                    <div>
                      <strong>{f.nama}</strong>
                      {i === 0 && <span className="fac-tag">tercepat</span>}
                      {f.igd && <span className="fac-tag">IGD</span>}
                      {f.radius_diperluas && <span className="fac-tag far">&gt; 30 km</span>}
                      <div className="muted small">
                        {f.jenis_label ? `${f.jenis_label} · ` : ''}
                        {distance(f)}
                      </div>
                    </div>
                    <div className="fac-actions">
                      <button type="button" className="btn-mini primary" onClick={() => route(f, kind)} title="Tampilkan rute di peta">
                        Rute
                      </button>
                      <a className="btn-mini" href={googleMapsUrl(here, [f.lat, f.lon])} target="_blank" rel="noreferrer" title="Navigasi di Google Maps">
                        ↗
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Tidak ditemukan di OpenStreetMap dalam radius pencarian.</p>
            )}
          </section>
        );
      })}
      <p className="muted small">
        Waktu tempuh: rute mobil OSRM dari titik kejadian (koordinat {p.jenis_koordinat?.toLowerCase()}). Titik evakuasi
        adalah kandidat 0,5–4 km dari lokasi, bukan TES resmi; ikuti arahan BPBD setempat. Darurat: 112 · Ambulans 118/119.
      </p>
    </div>
  );
}
