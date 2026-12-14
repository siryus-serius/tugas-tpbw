import { useMemo } from 'react';
import L from 'leaflet';
import { Marker, Popup, Tooltip } from 'react-leaflet';
import { FACILITY_TYPES } from '../../config/constants';
import { googleMapsUrl } from '../../services/routeApi';
import useMapZoom from './useMapZoom';

/** Di zoom ≥ ini, fasilitas semua kejadian ditampilkan (bukan hanya kejadian terpilih). */
const SHOW_ALL_ZOOM = 12;

const iconCache = new Map();
const icon = (kind, focus) => {
  const key = `${kind}-${focus}`;
  if (!iconCache.has(key)) {
    const t = FACILITY_TYPES[kind];
    const size = focus ? 26 : 20;
    iconCache.set(
      key,
      L.divIcon({
        className: '',
        html: `<span class="fac-pin${focus ? ' focus' : ''}" style="--c:${t.color}">${t.glyph}</span>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      })
    );
  }
  return iconCache.get(key);
};

/** Satu daftar datar fasilitas unik (per id OSM), dengan kejadian pertama yang merujuknya. */
function flatten(facilities, events) {
  const byNo = new Map(events.map((f) => [f.properties.no, f]));
  const seen = new Map();
  for (const [no, groups] of Object.entries(facilities?.events ?? {})) {
    const ev = byNo.get(Number(no));
    if (!ev) continue;
    for (const kind of Object.keys(FACILITY_TYPES)) {
      for (const f of groups[kind] ?? []) {
        const key = f.osm;
        if (!seen.has(key)) seen.set(key, { ...f, kind, eventNos: [] });
        seen.get(key).eventNos.push(ev.properties.no);
      }
    }
  }
  return [...seen.values()];
}

/**
 * Rumah sakit (H), puskesmas (P) dan kandidat titik evakuasi (E) dari OpenStreetMap.
 * Kejadian terpilih: fasilitasnya selalu tampil & lebih besar. Zoom ≥ 12: semua fasilitas.
 */
export default function FacilityLayer({ facilities, events, focusNo, onRoute }) {
  const zoom = useMapZoom();
  const all = useMemo(() => flatten(facilities, events), [facilities, events]);
  const byNo = useMemo(() => new Map(events.map((f) => [f.properties.no, f])), [events]);
  const visible = all.filter((f) => zoom >= SHOW_ALL_ZOOM || f.eventNos.includes(focusNo));

  return visible.map((f) => {
    const t = FACILITY_TYPES[f.kind];
    const focus = f.eventNos.includes(focusNo);
    const evNo = focus ? focusNo : f.eventNos[0];
    const ev = byNo.get(evNo);
    const evCoord = ev && [ev.geometry.coordinates[1], ev.geometry.coordinates[0]];
    const req = (from) => ({
      eventNo: evNo,
      eventLabel: ev ? `${ev.properties.kecamatan} (#${evNo})` : `#${evNo}`,
      from,
      to: { nama: f.nama, lat: f.lat, lon: f.lon, kind: f.kind },
    });
    return (
      <Marker key={f.osm} position={[f.lat, f.lon]} icon={icon(f.kind, focus)} zIndexOffset={focus ? 500 : 0}>
        <Tooltip direction="top" offset={[0, -10]}>
          {t.short} · {f.nama}
        </Tooltip>
        <Popup className="info-popup" minWidth={220}>
          <div className="fac-popup">
            <p className="eyebrow" style={{ color: t.color }}>
              {f.jenis_label ?? t.label}
            </p>
            <strong>{f.nama}</strong>
            {f.alamat && <div className="muted small">{f.alamat}</div>}
            {f.telepon && (
              <div className="small">
                Telp. <a href={`tel:${f.telepon}`}>{f.telepon}</a>
              </div>
            )}
            <p className="small muted">
              Dari kejadian {ev?.properties.kecamatan} (#{evNo}):{' '}
              {f.jalan
                ? `${f.jalan.km.toLocaleString('id-ID', { maximumFractionDigits: 1 })} km lewat jalan, ±${f.jalan.menit} menit`
                : `${f.jarak_lurus_km.toLocaleString('id-ID')} km garis lurus`}
            </p>
            <div className="fac-actions">
              {evCoord && (
                <button type="button" className="btn-mini primary" onClick={() => onRoute(req(evCoord))}>
                  Rute dari lokasi longsor
                </button>
              )}
              <button type="button" className="btn-mini" onClick={() => onRoute(req('me'))}>
                Dari lokasi saya
              </button>
              <a className="btn-mini" href={googleMapsUrl(null, [f.lat, f.lon])} target="_blank" rel="noreferrer">
                Google Maps ↗
              </a>
            </div>
          </div>
        </Popup>
      </Marker>
    );
  });
}
