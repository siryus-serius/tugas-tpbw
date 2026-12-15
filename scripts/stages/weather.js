/**
 * Tahap "weather": curah hujan & tutupan awan ERA5 sebelum tanggal setiap longsor.
 * Jendela 1/3/7 hari berakhir pada hari kalender sebelum kejadian karena jam kejadian tidak tersedia.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS, ROOT } from '../config.js';
import { fetchRetry, pool } from '../lib/http.js';

export const WEATHER = {
  endpoint: 'https://archive-api.open-meteo.com/v1/archive',
  source: 'Open-Meteo Historical Weather API',
  sourceUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
  model: 'era5',
  resolution: '0.25° (~25 km)',
  timezone: 'Asia/Jakarta',
  windows: [1, 3, 7],
};

const shiftDate = (date, offsetDays) => {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + offsetDays);
  return shifted.toISOString().slice(0, 10);
};
const round1 = (n) => Math.round(n * 10) / 10;

/** Ringkas data hourly ERA5 menjadi hari penuh dan akumulasi yang mendahului tanggal kejadian. */
export function summarizeEventWeather(hourly, eventDate) {
  if (
    !Array.isArray(hourly?.time) ||
    !Array.isArray(hourly?.rain) ||
    !Array.isArray(hourly?.cloud_cover) ||
    hourly.time.length !== hourly.rain.length ||
    hourly.time.length !== hourly.cloud_cover.length
  ) {
    throw new Error('Respons ERA5 tidak memiliki deret hourly rain/cloud_cover yang selaras');
  }

  const endDate = shiftDate(eventDate, -1);
  const startDate = shiftDate(eventDate, -7);
  const buckets = new Map();
  for (let offset = -7; offset <= -1; offset++) {
    buckets.set(shiftDate(eventDate, offset), { rain: [], cloud: [] });
  }

  hourly.time.forEach((time, i) => {
    const bucket = buckets.get(time.slice(0, 10));
    if (bucket) {
      bucket.rain.push(hourly.rain[i]);
      bucket.cloud.push(hourly.cloud_cover[i]);
    }
  });

  const daily = [...buckets].map(([date, values]) => {
    const fullDay = values.rain.length === 24 && values.cloud.length === 24;
    const validRain = fullDay && values.rain.every(Number.isFinite);
    const validCloud = fullDay && values.cloud.every(Number.isFinite);
    return {
      date,
      rain_mm: validRain ? round1(values.rain.reduce((sum, value) => sum + value, 0)) : null,
      cloud_cover_mean: validCloud ? round1(values.cloud.reduce((sum, value) => sum + value, 0) / 24) : null,
    };
  });

  const windows = Object.fromEntries(
    WEATHER.windows.map((days) => {
      const selected = daily.slice(-days);
      const rainComplete = selected.length === days && selected.every((day) => day.rain_mm != null);
      const cloudComplete = selected.length === days && selected.every((day) => day.cloud_cover_mean != null);
      return [
        `${days}d`,
        {
          days,
          from: selected[0]?.date ?? null,
          to: selected.at(-1)?.date ?? null,
          rain_mm: rainComplete ? round1(selected.reduce((sum, day) => sum + day.rain_mm, 0)) : null,
          cloud_cover_mean: cloudComplete
            ? round1(selected.reduce((sum, day) => sum + day.cloud_cover_mean, 0) / days)
            : null,
        },
      ];
    })
  );

  return { event_date: eventDate, start_date: startDate, end_date: endDate, daily, windows };
}

async function fetchEventWeather(feature) {
  const p = feature.properties;
  const [longitude, latitude] = feature.geometry.coordinates;
  const startDate = shiftDate(p.tanggal, -7);
  const endDate = shiftDate(p.tanggal, -1);
  const url = new URL(WEATHER.endpoint);
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    start_date: startDate,
    end_date: endDate,
    hourly: 'rain,cloud_cover',
    timezone: WEATHER.timezone,
    models: WEATHER.model,
  }).toString();

  const response = await fetchRetry(url.toString(), {
    init: {
      headers: { 'User-Agent': 'WebGIS-Longsor-Jabar/1.0' },
      signal: AbortSignal.timeout(30000),
    },
  });
  if (response.error) throw new Error(response.reason ?? 'Open-Meteo menolak permintaan');
  return { ...summarizeEventWeather(response.hourly, p.tanggal), model: WEATHER.model };
}

export async function runWeather({ log = console.log } = {}) {
  const events = JSON.parse(fs.readFileSync(PATHS.events, 'utf-8')).features.filter((f) => f.geometry?.coordinates);
  if (!events.length) throw new Error('Tidak ada kejadian berkoordinat untuk dipasangkan dengan cuaca');

  const results = await pool(events, 3, async (feature) => {
    const no = feature.properties.no;
    try {
      const weather = await fetchEventWeather(feature);
      log(`[+] #${no}: hujan 1/3/7 hari ${weather.windows['1d'].rain_mm}/${weather.windows['3d'].rain_mm}/${weather.windows['7d'].rain_mm} mm`);
      return [no, weather];
    } catch (err) {
      const error = `#${no} ${feature.properties.tanggal}: ${err.message}`;
      log(`[-] Cuaca ${error}`);
      return [no, { event_date: feature.properties.tanggal, error: err.message }];
    }
  });

  const entries = Object.fromEntries(results);
  const available = Object.values(entries).filter((entry) => !entry.error).length;
  if (!available) throw new Error('Semua permintaan data cuaca gagal; weather_events.json tidak ditulis');

  const output = {
    generated_at: new Date().toISOString(),
    source: WEATHER.source,
    source_url: WEATHER.sourceUrl,
    model: WEATHER.model,
    spatial_resolution: WEATHER.resolution,
    timezone: WEATHER.timezone,
    window_definition: 'Hari kalender penuh sebelum tanggal kejadian; tanggal kejadian tidak dihitung karena jam kejadian tidak tersedia.',
    events: entries,
  };
  fs.writeFileSync(PATHS.weatherOut, JSON.stringify(output, null, 1));
  log(`[✔] ${available}/${events.length} kejadian memiliki data cuaca · ${path.relative(ROOT, PATHS.weatherOut)}`);
}
