# WebGIS Longsor & Pergeseran Tanah Jawa Barat

Proyek tugas TPBW: peta kejadian longsor terverifikasi Jawa Barat (2021–2026) dan **deteksi otomatis anomali pergeseran tanah** dari Sentinel-1 InSAR, dilengkapi citra Sentinel-2 dan Sentinel-1 sebelum/sesudah kejadian.

## Fitur
- **Filter tahun**: menampilkan kejadian longsor dan pin anomali untuk tahun terpilih.
- **Pin anomali otomatis**: muncul bila kecepatan pergeseran tahun terpilih menyimpang signifikan dari rata-rata tahun-tahun sebelumnya, khusus area lereng (≥ 8°).
- **Panel detail kejadian**: Sentinel-2 warna asli dan NDVI, serta Sentinel-1 radar VV, sebelum dan sesudah kejadian.
- **Konteks cuaca kejadian**: thumbnail Sentinel-2 True Color 10 m berukuran ringan (192 px) dari scene dengan awan lokal paling sedikit, ditambah akumulasi hujan dan rata-rata tutupan awan ERA5 untuk 1, 3, dan 7 hari penuh sebelum kejadian. Jika salah satu scene Sentinel-2 pada pasangan pembanding tertutup awan lokal >40%, pembanding dibuka dengan radar Sentinel-1 bila tersedia.
- **Mosaik Sentinel-2 tahunan** (EOX cloudless 2019–2025).
- **Faktor Keamanan (FK) lereng**: kemiringan lereng (DEM) + skenario air tanah (Kering/Lembap/Jenuh) → model lereng tak hingga → warna titik Labil/Kritis/Stabil (Bowles 1989). Parameter tanah (c', φ', γ, z) bisa diubah dan FK dihitung ulang seketika.
- **Tanggap darurat & navigasi**: untuk setiap kejadian, 3 rumah sakit, 3 puskesmas, dan maksimal 3 kandidat titik evakuasi terdekat (OpenStreetMap), diurutkan menurut waktu tempuh jalan (OSRM). Tombol **Rute** menggambar jalur jalan di peta lengkap dengan petunjuk belokan berbahasa Indonesia; bisa juga dari **lokasi saya** (GPS) atau dibuka di Google Maps.
- **Gempa (data latar)**: riwayat USGS & BMKG tidak lagi ditampilkan sebagai titik, tetapi tetap dipakai untuk indeks kerawanan dan kolom "gempa pemicu?".
- **Prediksi kerawanan**: indeks gabungan FK, anomali InSAR, dan guncangan gempa 30 hari.
- **Validasi data**: 16 pemeriksaan otomatis, pembaruan bulanan hanya bila lolos.

## Arsitektur

```
.github/workflows/pipeline.yml   satu pipeline: data (mingguan) → lint + build → deploy GitHub Pages
scripts/
  pipeline.js                    entrypoint: node scripts/pipeline.js [events|insar|all]
  config.js                      path, frame LiCSAR, seluruh parameter metode
  stages/events.js               scene S1/S2 + kemiringan lereng per kejadian → sentinel_events.json
  stages/weather.js              hujan & tutupan awan ERA5 sebelum kejadian → weather_events.json
  stages/insar.js                anomali pergeseran tanah → insar/{anomalies.geojson, summary.json, *.png}
  lib/                           http, stac, licsar, raster, png, geo, terrain (modul murni & I/O terpisah)
Documents/WebGIS/jabar-landslide/src/
  main.jsx · App.jsx             titik masuk; App memuat data & tema lalu memilih halaman
  pages/                         LandingPage (globe pembuka) · MapPage (peta → dashboard → kejadian → validasi)
  components/
    landing/                     RetroGlobe, CloudField (desain Figma "Landing Page Globe Retro")
    layout/                      Navbar pill
    map/                         MapView & lapisan peta (kejadian, anomali, gempa, InSAR, popup terpilih)
    map-controls/                toolbar peta: lapisan, citra Sentinel, analisis FK, legenda
    popup/                       isi popup: detail kejadian/anomali/gempa, kartu FK & kerawanan, citra
    compare/                     penampil perbandingan sebelum/sesudah (Wayback, Sentinel, dNDVI)
    dashboard/                   statistik, grafik, tabel kejadian, daftar prediksi/anomali/gempa
    validation/                  laporan validasi data
    ui/                          komponen dasar: Checkbox, RadioGroup, SparkleToggle (Uiverse.io, MIT)
  hooks/                         state & data (useWebgisData, useMapFilters, useTheme, usePageScroll, …)
  services/                      akses API: data statis, BMKG, Planetary Computer, Wayback, dNDVI
  utils/                         kalkulasi murni: Faktor Keamanan, kerawanan, seismik, arah, statistik
  config/constants.js            konstanta tampilan & domain
  styles/                        tokens (tema) → base → per fitur → ui-kit → landing → responsive
design/landing-globe-retro/      ekspor asli Figma Make (arsip acuan desain, tidak ikut di-build)
```

Tidak ada server, database, maupun secret. Semua sumber data publik **tanpa login**:

| Data | Sumber |
|---|---|
| Kejadian longsor | BNPB / BPBD (dikurasi manual, `longsor_jabar_2021_2026.geojson`) |
| Interferogram Sentinel-1 | [COMET-LiCSAR](https://comet.nerc.ac.uk/comet-lics-portal/) (JASMIN + arsip CEDA) |
| Scene & render Sentinel-1 RTC / Sentinel-2 L2A | [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/) |
| Mosaik Sentinel-2 cloudless | [EOX s2maps.eu](https://s2maps.eu) (CC BY-NC-SA 4.0) |
| DEM Copernicus 90 m (kemiringan lereng titik kejadian) | [Open-Meteo Elevation API](https://open-meteo.com/) |
| Fasilitas kesehatan & kandidat titik evakuasi | [OpenStreetMap](https://www.openstreetmap.org/) via Overpass API (ODbL), tahap `facilities` |
| Rute jalan & waktu tempuh | [OSRM](https://project-osrm.org/) (server demo publik, profil mobil) |
| Hujan & tutupan awan historis | [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api), model ERA5 |
| Gempa terkini / riwayat gempa | [BMKG](https://data.bmkg.go.id/gempabumi) (wajib dicantumkan) / [USGS](https://earthquake.usgs.gov/fdsnws/event/1/) |

`himawaripy` adalah aplikasi wallpaper Himawari near-real-time yang sudah diarsipkan, bukan API hujan atau arsip citra untuk tanggal lampau. Karena itu pencocokan historis memakai reanalisis ERA5 untuk awan dan hujan; angka sekitar 25 km adalah konteks regional, bukan observasi titik maupun bukti penyebab longsor.

## Metode anomali pergeseran (ringkas)
1. Tiga frame LiCSAR mencakup Jabar: `098A_09673_121312` (asc), `047D_09652_111009` dan `149D_09700_081210` (desc).
2. Per tahun dipilih rantai interferogram berurutan 6–24 hari. Setiap interferogram di-multilook 2×2 (±220 m), dimasker koherensi ≥ 0,3, lalu di-*high-pass* ±2,6 km untuk membuang atmosfer dan ramp.
3. Kecepatan LOS tahunan dihitung dengan stacking: Σ pergeseran / Σ waktu. Piksel harus valid di ≥ 50% interferogram dan |v| ≤ 200 mm/thn.
4. Δv = v(tahun) − rata-rata tahun sebelumnya (baseline mulai 2019). Piksel dianggap anomali bila |Δv| ≥ 15 mm/thn, |z| ≥ 2,5, dan pencilan spasial (≥ 3×MAD).
5. Kelompok ≥ 3 piksel di lereng ≥ 8° menjadi satu pin.

**Keterbatasan:** C-band cepat kehilangan koherensi di lereng bervegetasi lebat, sehingga banyak lokasi longsor tidak punya piksel InSAR yang valid. Resolusi ±220 m hanya menangkap gerakan lambat yang luas. Pin adalah indikasi awal untuk dicek lapangan, bukan konfirmasi longsor.

## Faktor Keamanan lereng

FK = [c' + (γ − m·γw)·z·cos²β·tan φ'] / [γ·z·sin β·cos β] (lereng tak hingga), dengan m = rasio muka air sebagai **skenario** (0 kering, 0,5 lembap, 1 jenuh). Kemiringan β: kejadian = persentil-90 lereng ±400 m (DEM Copernicus 90 m); anomali = rata-rata klaster (DEM LiCSAR). FK adalah indikator regional, bukan pengganti uji geoteknik.

## Menjalankan

```bash
# Data (Node ≥ 22.2)
npm ci
npm run pipeline            # semua tahap; atau pipeline:events / pipeline:insar
                            # InSAR pertama kali ±30–40 menit, selanjutnya pakai cache data/insar/cache

# Web
cd Documents/WebGIS/jabar-landslide
npm ci
npm run lint && npm run build
npm run dev
```

Untuk deploy GitHub Pages, aktifkan sekali di **Settings → Pages → Source: GitHub Actions**.
