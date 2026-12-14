import { useMemo } from 'react';
import { GeoJSON, MapContainer, TileLayer, ZoomControl } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { BASEMAPS, MAP_CENTER } from '../../config/constants';
import { yearLabel } from '../../utils/years';
import AnomalyLayer from './AnomalyLayer';
import BigEventPulse from './BigEventPulse';
import EventsByZoom from './EventsByZoom';
import FlyToSelected from './FlyToSelected';
import HeatLayer from './HeatLayer';
import MapResizeWatcher from './MapResizeWatcher';
import FacilityLayer from './FacilityLayer';
import RouteLayer from './RouteLayer';
import SelectedPopup from './SelectedPopup';

const ADM_STYLE = { color: '#64748b', weight: 1, fillOpacity: 0, interactive: false };

export default function MapView({ data, filters, imagery, stability, risk, quakes, region, bigEvents = [], selected, onSelect, route, routeStep, onRoute, theme }) {
  const { basemap, layers, year, years, yearAnomalies, colorMode } = filters;
  const bm = BASEMAPS[basemap];
  const selectedId = selected?.feature.id;
  const ctx = useMemo(() => ({ year, colorMode, stability: stability.byId, risk }), [year, colorMode, stability.byId, risk]);

  // Peta panas: kejadian terverifikasi berkoordinat pada periode terpilih
  const { periodEvents } = region;
  const heatPoints = useMemo(
    () => periodEvents.filter((f) => f.geometry?.coordinates).map((f) => [f.geometry.coordinates[1], f.geometry.coordinates[0], 1]),
    [periodEvents]
  );

  return (
    <MapContainer className="map" center={MAP_CENTER} zoom={8} minZoom={7} preferCanvas zoomControl={false}>
      <ZoomControl position="bottomright" />
      <TileLayer
        key={`${basemap}-${theme}`}
        url={bm.url}
        attribution={bm.attribution}
        className={bm.themed ? `tiles-themed tiles-${theme}` : undefined}
      />

      {imagery.url && (
        <TileLayer
          key={imagery.url}
          url={imagery.url}
          opacity={0.9}
          maxNativeZoom={14}
          attribution="Copernicus Sentinel data, render: Microsoft Planetary Computer"
        />
      )}

      {layers.adm && data.adm && <GeoJSON data={data.adm} style={ADM_STYLE} />}
      {layers.heat && <HeatLayer points={heatPoints} />}
      {layers.facilities && (
        <FacilityLayer
          facilities={data.facilities}
          events={data.events}
          focusNo={selected?.type === 'event' ? selected.feature.properties.no : route?.eventNo}
          onRoute={onRoute}
        />
      )}
      {route && <RouteLayer route={route} stepFocus={routeStep} />}
      {layers.events && (
        <EventsByZoom
          events={data.events}
          region={region}
          adm={data.adm}
          periodLabel={yearLabel(year, years)}
          ctx={ctx}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      )}
      {layers.events && <BigEventPulse events={bigEvents} onSelect={onSelect} />}
      {layers.anomalies && <AnomalyLayer anomalies={yearAnomalies} ctx={ctx} selectedId={selectedId} onSelect={onSelect} />}

      {selected && (
        <SelectedPopup
          selected={selected}
          data={data}
          stability={stability}
          risk={risk}
          quakes={quakes.all}
          onRoute={onRoute}
          onClose={(id) => onSelect((s) => (s?.feature.id === id ? null : s))}
        />
      )}
      <FlyToSelected selected={selected} />
      <MapResizeWatcher />
    </MapContainer>
  );
}
