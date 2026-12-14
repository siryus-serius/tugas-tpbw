/**
 * Tahap "facilities": fasilitas kesehatan & kandidat titik evakuasi terdekat untuk setiap kejadian longsor.
 *
 *   longsor_jabar_2021_2026.geojson
 *     → OpenStreetMap (Overpass API): rumah sakit, puskesmas, titik kumpul, kantor desa/kecamatan,
 *       lapangan, sekolah, shelter
 *     → OSRM (router.project-osrm.org): jarak & waktu tempuh JALAN dari titik kejadian
 *     → public/data/fasilitas_evakuasi.json
 *
 * Pemilihan:
 *   - Rumah sakit: 3 tercepat lewat jalan dari 8 kandidat terdekat garis lurus (radius 30 km).
 *   - Puskesmas: 3 tercepat dari 8 kandidat terdekat (radius 12 km).
 *   - Titik evakuasi: kandidat 0,5–4 km dari titik kejadian (di luar zona longsoran langsung), satu per
 *     jenis (titik kumpul resmi OSM > kantor desa/kecamatan > lapangan > sekolah > shelter), maksimal 3.
 *     Ini KANDIDAT berdasarkan fungsi bangunan/ruang terbuka, bukan TES resmi BPBD.
 *
 * Bila OSRM gagal, urutan memakai jarak garis lurus (road = null). Tidak perlu login/secret.
 */
import fs from 'fs';
import path from 'path';
import { PATHS, PUBLIC_DATA } from '../config.js';

export const FACILITIES = {
  out: path.join(PUBLIC_DATA, 'fasilitas_evakuasi.json'),
  overpass: 'https://overpass-api.de/api/interpreter',
  osrm: 'https://router.project-osrm.org',
  bbox: '(-7.95,106.3,-6.0,108.9)',
  radiusHospitalKm: 30,
  radiusPuskesmasKm: 12,
  evacMinKm: 0.5,
  evacMaxKm: 4,
  candidates: 12,
  keep: 3,
};

/** Jenis titik evakuasi, urut prioritas. */
export const EVAC_KINDS = [
  { key: 'titik_kumpul', label: 'Titik kumpul evakuasi', test: (t) => t.emergency === 'assembly_point' },
  {
    key: 'kantor_desa',
    label: 'Kantor desa/kelurahan/kecamatan',
    test: (t) =>
      t.amenity === 'townhall' ||
      (t.office === 'government' && /kantor\s*(desa|kelurahan|kecamatan|kepala desa)|balai\s*desa|^desa\b|^kecamatan|^kelurahan/i.test(t.name ?? '')),
  },
  { key: 'lapangan', label: 'Lapangan/ruang terbuka', test: (t) => /^(pitch|stadium|sports_centre)$/.test(t.leisure ?? '') },
  { key: 'sekolah', label: 'Sekolah', test: (t) => t.amenity === 'school' },
  { key: 'shelter', label: 'Shelter', test: (t) => t.amenity === 'shelter' },
];

// Di OSM Indonesia tag amenity=hospital dipakai juga untuk puskesmas, klinik, bidan, apotek, bahkan klinik
// kecantikan → klasifikasi ditentukan dari NAMA. RS: nama memuat "Rumah Sakit"/RS…/Hospital.
const PKM_NAME = /puskesmas|\bpkm\b/i;
const RS_NAME = /rumah\s*sakit|\brs[a-z]*\b|hospital/i;
// RS khusus (jiwa, gigi, mata, ibu & anak, …) dan titik pintu/gerbang tidak dipakai untuk penanganan korban.
const NOT_RS_NAME =
  /klinik|clinic|apote?k|apotik|bidan|praktek|praktik|posyandu|beauty|dental|aesthetic|bersalin|jiwa|gigi|rsgm|mata\b|ginjal|jantung|kusta|paru|\brsb\b|\brsia\b|ibu dan anak|pintu|gerbang|parkir/i;
const ENTRANCE = /pintu|gerbang|parkir|entrance|gate\b|paralayang|sirkuit/i;
export const isPuskesmas = (t) => PKM_NAME.test(t.name ?? '') && t.amenity !== 'pharmacy' && !ENTRANCE.test(t.name ?? '');
export const isHospital = (t) =>
  (t.amenity === 'hospital' || t.healthcare === 'hospital') && RS_NAME.test(t.name ?? '') && !PKM_NAME.test(t.name ?? '') && !NOT_RS_NAME.test(t.name ?? '');

export function haversineKm([lat1, lon1], [lat2, lon2]) {
  const R = 6371;
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Satu objek bisa tergambar dua kali di OSM (node + gedung): buang yang namanya sama atau < 250 m. */
const normName = (n) =>
  (n ?? '')
    .toLowerCase()
    .replace(/rumah\s*sakit(\s*umum)?(\s*daerah)?|\brs[a-z]*\b|\bdr\.?|[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const dedupe = (list) =>
  list.reduce((out, x) => {
    const dup = out.some(
      (y) => (normName(y.p.nama) && normName(y.p.nama) === normName(x.p.nama)) || haversineKm([y.p.lat, y.p.lon], [x.p.lat, x.p.lon]) < 0.25
    );
    return dup ? out : [...out, x];
  }, []);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(query, { tries = 3 } = {}) {
  for (let i = 1; i <= tries; i++) {
    const res = await fetch(FACILITIES.overpass, { method: 'POST', body: `data=${encodeURIComponent(query)}` });
    if (res.ok) return (await res.json()).elements;
    if (i === tries) throw new Error(`Overpass HTTP ${res.status}`);
    await sleep(15000 * i);
  }
}

/** Elemen OSM → { id, nama, lat, lon, tags } (way/relation memakai titik tengah). */
const toPlace = (e) => {
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  const t = e.tags ?? {};
  return lat == null ? null : { osm: `${e.type}/${e.id}`, nama: t.name ?? null, lat, lon, tags: t };
};

/** Jarak & durasi jalan dari satu titik ke banyak tujuan (OSRM table). */
async function osrmTable(from, tos) {
  if (!tos.length) return [];
  const coords = [from, ...tos].map(([lat, lon]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(';');
  const url = `${FACILITIES.osrm}/table/v1/driving/${coords}?sources=0&annotations=duration,distance`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    return tos.map((_, i) => {
      const d = j.distances?.[0]?.[i + 1];
      const t = j.durations?.[0]?.[i + 1];
      return d == null ? null : { km: +(d / 1000).toFixed(2), menit: Math.round(t / 60) };
    });
  } catch {
    return tos.map(() => null);
  } finally {
    await sleep(1100); // sopan terhadap server demo OSRM (≈1 permintaan/detik)
  }
}

const slim = (p, here, road) => ({
  nama: p.nama,
  lat: +p.lat.toFixed(6),
  lon: +p.lon.toFixed(6),
  osm: p.osm,
  jarak_lurus_km: +haversineKm(here, [p.lat, p.lon]).toFixed(2),
  jalan: road,
  ...(p.tags['addr:full'] || p.tags['addr:street'] ? { alamat: p.tags['addr:full'] ?? p.tags['addr:street'] } : {}),
  ...(p.tags.phone || p.tags['contact:phone'] ? { telepon: p.tags.phone ?? p.tags['contact:phone'] } : {}),
  ...(p.tags.emergency === 'yes' ? { igd: true } : {}),
});

/** Ambil `keep` tercepat lewat jalan dari kandidat terdekat garis lurus. */
async function nearestByRoad(here, places, maxKm) {
  const near = places
    .map((p) => ({ p, d: haversineKm(here, [p.lat, p.lon]) }))
    .filter((x) => x.d <= maxKm)
    .sort((a, b) => a.d - b.d);
  const cand = dedupe(near).slice(0, FACILITIES.candidates);
  const roads = await osrmTable(here, cand.map((x) => [x.p.lat, x.p.lon]));
  return cand
    .map((x, i) => slim(x.p, here, roads[i]))
    .sort((a, b) => (a.jalan?.menit ?? a.jarak_lurus_km * 3) - (b.jalan?.menit ?? b.jarak_lurus_km * 3))
    .slice(0, FACILITIES.keep);
}

/** RS terdekat; bila tidak ada dalam radius normal (daerah terpencil), cari sampai 2× radius dan tandai. */
async function nearestHospitals(here, hospitals) {
  const near = await nearestByRoad(here, hospitals, FACILITIES.radiusHospitalKm);
  if (near.length) return near;
  const far = await nearestByRoad(here, hospitals, FACILITIES.radiusHospitalKm * 2);
  return far.map((f) => ({ ...f, radius_diperluas: true }));
}

async function evacuation(here, places) {
  const picks = [];
  for (const kind of EVAC_KINDS) {
    const best = places
      .filter((p) => kind.test(p.tags) && !ENTRANCE.test(p.nama ?? ''))
      .map((p) => ({ p, d: haversineKm(here, [p.lat, p.lon]) }))
      .filter((x) => x.d >= FACILITIES.evacMinKm && x.d <= FACILITIES.evacMaxKm)
      .sort((a, b) => !a.p.nama - !b.p.nama || a.d - b.d)[0]; // utamakan yang bernama
    if (best) picks.push({ kind, p: best.p });
    if (picks.length === FACILITIES.keep) break;
  }
  const roads = await osrmTable(here, picks.map((x) => [x.p.lat, x.p.lon]));
  return picks.map((x, i) => ({ jenis: x.kind.key, jenis_label: x.kind.label, ...slim(x.p, here, roads[i]), nama: x.p.nama ?? x.kind.label }));
}

export async function runFacilities({ log = console.log } = {}) {
  const geo = JSON.parse(fs.readFileSync(PATHS.events, 'utf-8'));
  const events = geo.features.filter((f) => f.geometry?.coordinates);
  const bb = FACILITIES.bbox;

  log('[*] Overpass: fasilitas kesehatan se-Jawa Barat…');
  const health = (
    await overpass(
      `[out:json][timeout:240];(nwr["amenity"="hospital"]${bb};nwr["healthcare"="hospital"]${bb};nwr["amenity"="clinic"]["name"~"[Pp]uskesmas|PKM"]${bb};nwr["healthcare"="centre"]${bb};);out center tags;`
    )
  )
    .map(toPlace)
    .filter(Boolean);
  const hospitals = health.filter((p) => isHospital(p.tags) && p.nama);
  const puskesmas = health.filter((p) => isPuskesmas(p.tags) && p.nama);
  log(`    ${hospitals.length} rumah sakit, ${puskesmas.length} puskesmas`);

  log('[*] Overpass: kandidat titik evakuasi di sekitar kejadian…');
  let q = '[out:json][timeout:240];(';
  for (const f of events) {
    const [lon, lat] = f.geometry.coordinates;
    const a = `(around:${FACILITIES.evacMaxKm * 1000},${lat},${lon})`;
    q += `nwr["emergency"="assembly_point"]${a};nwr["amenity"="townhall"]${a};nwr["office"="government"]${a};nwr["leisure"~"^(pitch|stadium|sports_centre)$"]${a};nwr["amenity"="shelter"]${a};nwr["amenity"="school"]${a};`;
  }
  const evacPlaces = (await overpass(`${q});out center tags;`)).map(toPlace).filter(Boolean);
  log(`    ${evacPlaces.length} kandidat`);

  const out = {};
  for (const f of events) {
    const [lon, lat] = f.geometry.coordinates;
    const here = [lat, lon];
    out[f.properties.no] = {
      rumah_sakit: await nearestHospitals(here, hospitals),
      puskesmas: await nearestByRoad(here, puskesmas, FACILITIES.radiusPuskesmasKm),
      evakuasi: await evacuation(here, evacPlaces),
    };
    log(`    #${f.properties.no} ${f.properties.kecamatan}: RS ${out[f.properties.no].rumah_sakit.length}, PKM ${out[f.properties.no].puskesmas.length}, evakuasi ${out[f.properties.no].evakuasi.length}`);
  }

  fs.writeFileSync(
    FACILITIES.out,
    JSON.stringify(
      {
        generated: new Date().toISOString(),
        sumber: 'OpenStreetMap contributors (Overpass API, ODbL); jarak jalan: OSRM (profil mobil)',
        catatan:
          'Titik evakuasi adalah kandidat (titik kumpul OSM, kantor desa/kecamatan, lapangan, sekolah) berjarak 0,5–4 km dari titik kejadian, bukan Tempat Evakuasi Sementara resmi BPBD. Koordinat kejadian umumnya pusat desa (perkiraan).',
        events: out,
      },
      null,
      1
    )
  );
  log(`[+] ${path.basename(FACILITIES.out)}: ${Object.keys(out).length} kejadian`);
}
