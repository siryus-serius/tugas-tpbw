import { useEffect, useMemo, useState } from 'react';
import ImageryControls from '../components/map-controls/ImageryControls';
import LayerControls from '../components/map-controls/LayerControls';
import MapLegend from '../components/map-controls/MapLegend';
import StabilityControls from '../components/map-controls/StabilityControls';
import ValidationReport from '../components/validation/ValidationReport';
import Methodology from '../components/validation/Methodology';
import Dashboard from '../components/dashboard/Dashboard';
import EventTable from '../components/dashboard/EventTable';
import Navbar from '../components/layout/Navbar';
import MapToolbar from '../components/map-controls/MapToolbar';
import MapView from '../components/map/MapView';
import useEarthquakes from '../hooks/useEarthquakes';
import useMapFilters from '../hooks/useMapFilters';
import useMonitoringPoints from '../hooks/useMonitoringPoints';
import usePageScroll from '../hooks/usePageScroll';
import useSentinelMosaic from '../hooks/useSentinelMosaic';
import useSlopeStability from '../hooks/useSlopeStability';
import useSusceptibility from '../hooks/useSusceptibility';
import useRegionGroups from '../hooks/useRegionGroups';
import useTimelinePlayer from '../hooks/useTimelinePlayer';
import TimelinePlayer from '../components/map-controls/TimelinePlayer';
import RoutePanel from '../components/map-controls/RoutePanel';
import useRoute from '../hooks/useRoute';
import { BIG_DEATHS } from '../config/constants';
import { isAllYears } from '../utils/years';
import { yearLabel } from '../utils/years';

const SECTIONS = [
  { id: 'peta', label: 'Peta' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'kejadian', label: 'Kejadian' },
  { id: 'validasi', label: 'Validasi' },
  { id: 'metodologi', label: 'Metodologi' },
];
const SECTION_IDS = SECTIONS.map((s) => s.id);

/**
 * Halaman aplikasi (satu halaman yang bisa di-scroll): navbar → peta → dashboard → daftar kejadian → validasi.
 * Data & tema dikelola App (dibagi dengan halaman pembuka).
 */
export default function MapPage({ data, theme, onToggleTheme, initialSection = 'peta', onHome }) {
  const filters = useMapFilters(data);
  const quakesLive = useEarthquakes(data.quakes);
  const points = useMonitoringPoints(data);
  const stability = useSlopeStability(points);
  const risk = useSusceptibility(points, {
    stability: stability.byId,
    yearAnomalies: filters.yearAnomalies,
    quakes: quakesLive.all,
  });
  const imagery = useSentinelMosaic({
    enabled: filters.layers.s2,
    presetKey: filters.imageryPreset,
    year: filters.imageryYear,
    month: filters.imageryMonth,
  });
  const region = useRegionGroups(data, filters);
  const player = useTimelinePlayer(filters.years, filters.year, filters.setYear);
  // Kejadian besar pada tahun terpilih (bukan mode semua tahun), terbesar dulu
  const bigEvents = useMemo(
    () =>
      isAllYears(filters.year)
        ? []
        : region.periodEvents
            .filter((f) => (f.properties.korban_meninggal ?? 0) >= BIG_DEATHS)
            .sort((a, b) => b.properties.korban_meninggal - a.properties.korban_meninggal),
    [region.periodEvents, filters.year]
  );
  const { active, scrollTo } = usePageScroll(SECTION_IDS);
  const [selected, setSelected] = useState(null); // { type: 'event' | 'anomaly', feature }
  const nav = useRoute();
  const [routeStep, setRouteStep] = useState(null);
  const startRoute = (req) => {
    setRouteStep(null);
    setSelected(null); // tutup popup agar rute terlihat; fasilitas kejadian tetap ditandai lewat route.eventNo
    if (!filters.layers.facilities) filters.toggleLayer('facilities');
    nav.request(req);
  };
  const closeRoute = () => {
    setRouteStep(null);
    nav.clear();
  };

  // Datang dari halaman pembuka → langsung ke bagian yang dipilih
  useEffect(() => {
    if (initialSection !== 'peta') requestAnimationFrame(() => scrollTo(initialSection, { immediate: true }));
  }, [initialSection, scrollTo]);

  // Di peta: gempa riwayat tahun aktif (atau semua tahun) + seluruh gempa BMKG terkini di sekitar Jabar
  const quakes = useMemo(() => {
    const yr = String(filters.year);
    const visible = quakesLive.all.filter(
      (q) => filters.allYears || q.properties.source === 'BMKG' || q.properties.time.startsWith(yr)
    );
    return { ...quakesLive, visible };
  }, [quakesLive, filters.year, filters.allYears]);

  const ctx = useMemo(
    () => ({ year: filters.year, colorMode: filters.colorMode, stability: stability.byId, risk }),
    [filters.year, filters.colorMode, stability.byId, risk]
  );
  const visibleIds = [
    ...(filters.layers.events ? data.events.map((f) => f.id) : []),
    ...(filters.layers.anomalies ? filters.yearAnomalies.map((f) => f.id) : []),
  ];
  const valFail = data.validation?.summary.fail ?? 0;
  const valWarn = data.validation?.summary.warn ?? 0;

  // Pilih titik dari dashboard/tabel → gulir ke peta lalu buka popup
  const selectOnMap = (sel) => {
    setSelected(sel);
    scrollTo('peta');
  };

  const toolbar = [
    {
      key: 'peta',
      label: 'Lapisan & citra',
      content: (
        <>
          <LayerControls filters={filters} region={region} />
          <ImageryControls filters={filters} imagery={imagery} />
        </>
      ),
    },
    {
      key: 'analisis',
      label: 'Analisis',
      content: (
        <StabilityControls
          colorMode={filters.colorMode}
          setColorMode={filters.setColorMode}
          visibleIds={visibleIds}
          stability={stability}
        />
      ),
    },
    {
      key: 'keterangan',
      label: 'Keterangan peta',
      content: <MapLegend colorMode={filters.colorMode} layers={filters.layers} period={yearLabel(filters.year, filters.years)} region={region} galura={data.galura} />,
    },
  ];

  return (
    <div className="page">
      <Navbar
        sections={SECTIONS}
        active={active}
        onNavigate={scrollTo}
        years={filters.yearOptions}
        year={filters.year}
        setYear={filters.setYear}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onHome={onHome}
        validationBadge={
          data.validation && (
            <span className={`val-badge ${valFail ? 'fail' : valWarn ? 'warn' : 'pass'}`}>
              {valFail ? '✗' : valWarn ? '!' : '✓'}
            </span>
          )
        }
      />

      <main>
        <section id="peta" className="map-section">
          <MapView
            data={data}
            filters={filters}
            imagery={imagery}
            stability={stability}
            risk={risk}
            quakes={quakes}
            region={region}
            bigEvents={bigEvents}
            selected={selected}
            onSelect={setSelected}
            route={nav.route}
            routeStep={routeStep}
            onRoute={startRoute}
            theme={theme}
          />
          <MapToolbar items={toolbar} />
          <RoutePanel
            route={nav.route}
            onClose={closeRoute}
            onStep={setRouteStep}
            onRetry={() => nav.route && startRoute({ ...nav.route, from: nav.route.fromKind === 'me' ? 'me' : nav.route.from })}
          />
          <TimelinePlayer years={filters.years} year={filters.year} setYear={filters.setYear} player={player} bigEvents={bigEvents} />
        </section>

        <section id="dashboard" className="content-section">
          <Dashboard data={data} filters={filters} ctx={ctx} risk={risk} onSelect={selectOnMap} />
        </section>

        <section id="kejadian" className="content-section">
          <EventTable events={data.allEvents} stability={stability.byId} risk={risk} onSelect={selectOnMap} />
        </section>

        <section id="validasi" className="content-section">
          <div className="section-head">
            <h2>Validasi data</h2>
            <p className="muted">Hasil pemeriksaan otomatis pipeline bulanan.</p>
          </div>
          <div className="card">
            <ValidationReport validation={data.validation} />
          </div>
        </section>

        <section id="metodologi" className="content-section">
          <div className="section-head">
            <h2>Metodologi</h2>
            <p className="muted">Cara pengambilan setiap data, penentuan koordinat, pembaruan, dan keterbatasannya.</p>
          </div>
          <Methodology events={data.allEvents} />
        </section>

        <footer className="page-footer muted small">
          Data: BNPB/BPBD &amp; media (kejadian), BMKG (gempa terkini — Data Terbuka BMKG), USGS (riwayat gempa),
          COMET-LiCSAR (InSAR Sentinel-1), Microsoft Planetary Computer (Sentinel-1/2), Esri Wayback (citra resolusi
          tinggi), Open-Meteo (DEM Copernicus), Galura Data Jabar (DPMD), OpenStreetMap (peta dasar, geocoding, fasilitas kesehatan & titik evakuasi), OSRM (rute jalan), geoBoundaries (batas wilayah).
          {data.validation && ` Data bulan ${data.validation.data_month}.`}
        </footer>
      </main>
      {data.error && <div className="toast error">Gagal memuat data: {data.error}</div>}
    </div>
  );
}
