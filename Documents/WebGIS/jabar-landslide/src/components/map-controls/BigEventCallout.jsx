import { BIG_DEATHS } from '../../config/constants';
import { shortKab } from '../../utils/format';
import { isAllYears } from '../../utils/years';

export default function BigEventCallout({ year, bigEvents }) {
  if (isAllYears(year)) return null;
  return (
    <div className="map-event-highlights" aria-live="polite">
      {bigEvents.length ? (
        bigEvents.map((f) => (
          <span key={f.id} className="map-event-highlight">
            <i aria-hidden="true" />
            {f.properties.kecamatan}, {shortKab(f.properties.kabupaten)} — <b>{f.properties.korban_meninggal}</b> meninggal
          </span>
        ))
      ) : (
        <span className="muted">Tidak ada kejadian besar (≥ {BIG_DEATHS} korban) tercatat tahun ini.</span>
      )}
    </div>
  );
}
