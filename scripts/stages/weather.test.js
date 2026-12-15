import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeEventWeather } from './weather.js';

function hourlyForDays(startDate, dayCount) {
  const time = [];
  const rain = [];
  const cloud_cover = [];
  const start = new Date(`${startDate}T00:00:00Z`);
  for (let day = 0; day < dayCount; day++) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + day);
    const dayLabel = date.toISOString().slice(0, 10);
    for (let hour = 0; hour < 24; hour++) {
      time.push(`${dayLabel}T${String(hour).padStart(2, '0')}:00`);
      rain.push((day + 1) / 24);
      cloud_cover.push(40 + day);
    }
  }
  return { time, rain, cloud_cover };
}

test('summarizes full calendar days before an event into 1, 3, and 7 day windows', () => {
  const result = summarizeEventWeather(hourlyForDays('2024-01-02', 7), '2024-01-09');

  assert.equal(result.start_date, '2024-01-02');
  assert.equal(result.end_date, '2024-01-08');
  assert.deepEqual(result.windows['1d'], {
    days: 1,
    from: '2024-01-08',
    to: '2024-01-08',
    rain_mm: 7,
    cloud_cover_mean: 46,
  });
  assert.equal(result.windows['3d'].rain_mm, 18);
  assert.equal(result.windows['7d'].rain_mm, 28);
  assert.equal(result.windows['7d'].cloud_cover_mean, 43);
});

test('does not present incomplete hourly data as a full-day total', () => {
  const hourly = hourlyForDays('2024-01-02', 7);
  hourly.rain[0] = null;
  const result = summarizeEventWeather(hourly, '2024-01-09');

  assert.equal(result.daily[0].rain_mm, null);
  assert.equal(result.daily[0].cloud_cover_mean, 40);
  assert.equal(result.windows['7d'].rain_mm, null);
  assert.equal(result.windows['1d'].rain_mm, 7);
});
