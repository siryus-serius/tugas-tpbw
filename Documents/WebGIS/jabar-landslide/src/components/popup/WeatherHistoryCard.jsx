import { useState } from 'react';
import { cropUrl, sceneDate } from '../../utils/sentinelImagery';
import CompareViewer from '../compare/CompareViewer';

const WINDOWS = [
  ['1d', '1 hari sebelum'],
  ['3d', '3 hari sebelum'],
  ['7d', '7 hari sebelum'],
];

const format = (value) => (Number.isFinite(value) ? value.toFixed(1) : '–');
const cloudPercent = (scene) => scene?.local_cloud ?? scene?.cloud;

export default function WeatherHistoryCard({ weather, scenes, coord, compare, movement }) {
  const [compareOpen, setCompareOpen] = useState(false);
  const cloudyS2Pair = ['pre', 'post'].some((period) => (cloudPercent(scenes?.s2?.[period]) ?? 0) > 40);
  const comparisonUsesRadar = cloudyS2Pair && scenes?.s1?.pre && scenes?.s1?.post;
  const clearestScene = ['pre', 'post']
    .map((period) => {
      const scene = scenes?.s2?.[period];
      return scene
        ? {
            period: period === 'pre' ? 'Sebelum' : 'Sesudah',
            id: scene.id ?? scene,
            cloud: cloudPercent(scene),
          }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.cloud ?? Infinity) - (b.cloud ?? Infinity))[0];
  const sceneImage = clearestScene && coord ? cropUrl('s2_true', clearestScene.id, coord, 0.015) : null;
  const [imageState, setImageState] = useState({ src: null, status: 'loading' });
  const imageLoaded = imageState.src === sceneImage && imageState.status === 'loaded';
  const imageFailed = imageState.src === sceneImage && imageState.status === 'failed';

  const retryImage = () => {
    setImageState({ src: sceneImage, status: 'loading' });
  };

  return (
    <section className="impact weather-card">
      <h3>Citra awan &amp; hujan sebelum kejadian</h3>
      {clearestScene && (
        <div className="weather-scene-wrap">
          <h4>Scene Sentinel-2 paling minim awan</h4>
          <figure className="weather-scene">
            {sceneImage && !imageFailed ? (
              <button
                type="button"
                className={`weather-scene-image${imageLoaded ? ' is-loaded' : ''}`}
                onClick={() => setCompareOpen(true)}
                aria-label="Buka pembanding citra Sentinel-2"
                title="Klik untuk membandingkan dan meng-enhance citra"
                aria-busy={!imageLoaded}
              >
                {!imageLoaded && <span className="weather-scene-loading" role="status">Memuat pratinjau…</span>}
                <img
                  src={sceneImage}
                  alt={`Citra Sentinel-2 paling minim awan, scene ${clearestScene.period.toLowerCase()}`}
                  loading="lazy"
                  decoding="async"
                  onLoad={() => setImageState({ src: sceneImage, status: 'loaded' })}
                  onError={() => setImageState({ src: sceneImage, status: 'failed' })}
                />
              </button>
            ) : (
              sceneImage ? (
                <button type="button" className="weather-scene-empty" onClick={retryImage}>
                  Gagal dimuat · coba lagi
                </button>
              ) : (
                <span className="weather-scene-empty">Citra tidak tersedia</span>
              )
            )}
            <figcaption>
              <strong>True color · 10 m</strong>
              <span>{clearestScene.period} · {sceneDate(clearestScene.id)}</span>
              <span>Awan lokal: {format(clearestScene.cloud)}%</span>
            </figcaption>
          </figure>
          <p className="muted small weather-note">
            Dipilih dari scene sebelum/sesudah yang tersedia; tanggal citra bisa berbeda dari tanggal kejadian. Klik citra untuk membandingkan.
          </p>
          {cloudyS2Pair && (
            <p className="muted small weather-note">
              {comparisonUsesRadar
                ? 'Salah satu scene Sentinel-2 tertutup awan lebih dari 40% di lokasi. Pembanding akan dibuka dengan radar Sentinel-1 agar awan tidak menutupi permukaan; True color Sentinel-2 tetap bisa dipilih dari menu sumber.'
                : 'Salah satu scene Sentinel-2 tertutup awan lebih dari 40% di lokasi dan pasangan radar Sentinel-1 tidak tersedia.'}
            </p>
          )}
        </div>
      )}
      {weather?.error ? (
        <p className="muted small">Data cuaca gagal diambil: {weather.error}</p>
      ) : weather?.windows ? (
        <>
          <div className="impact-group">
            <table>
              <thead>
                <tr>
                  <th scope="col">Periode</th>
                  <th scope="col" className="num">Hujan (mm)</th>
                  <th scope="col" className="num">Awan ERA5 (%)</th>
                </tr>
              </thead>
              <tbody>
                {WINDOWS.map(([key, label]) => {
                  const window = weather.windows[key];
                  return (
                    <tr key={key}>
                      <td>{label}</td>
                      <td className="num">{format(window?.rain_mm)}</td>
                      <td className="num">{format(window?.cloud_cover_mean)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted small weather-note">
            Akumulasi memakai hari penuh sebelum tanggal longsor; tanggal kejadian tidak dihitung karena jamnya tidak diketahui.
            Hujan dan awan ERA5 adalah estimasi regional (~25 km), bukan pengukuran di lokasi atau bukti penyebab longsor.
          </p>
        </>
      ) : (
        <p className="muted small">Data historis cuaca belum tersedia untuk kejadian ini.</p>
      )}
      <p className="muted small weather-source">
        Sumber: <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noreferrer">Open-Meteo ERA5</a>
        {weather?.model ? ` · model ${weather.model.toUpperCase()}` : ''} · Citra: Sentinel-2 / Microsoft Planetary Computer
      </p>
      {compareOpen && (
        <CompareViewer
          title={comparisonUsesRadar ? 'Perbandingan radar Sentinel-1 (minim gangguan awan)' : 'Enhance citra Sentinel-2'}
          coord={coord}
          scenes={compare.scenes}
          period={compare.period}
          movement={movement}
          initialSource={comparisonUsesRadar ? 's1_rgb' : 's2_true'}
          onClose={() => setCompareOpen(false)}
        />
      )}
    </section>
  );
}
