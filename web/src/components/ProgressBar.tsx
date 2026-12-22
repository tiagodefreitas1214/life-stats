// Progress toward a goal, under a Log card and on a Stats card: nothing when there is nothing to measure against.
import { meterOf, type MeterInput } from './meter';

export function ProgressBar({ meter: input }: { meter: MeterInput }) {
  const meter = meterOf(input);
  if (!meter) return null;
  const labelled = meter.marks.filter((mark) => mark.label);
  return (
    <div className="meter" role="presentation">
      <div className="track">
        <i className={'fill f-' + meter.status} style={{ width: meter.fill }} />
        {meter.marks.map((mark) => (
          <b key={mark.cls} className={'tick t-' + mark.cls} style={{ left: mark.at }} />
        ))}
      </div>
      {labelled.length > 0 && (
        <div className="ticks">
          {labelled.map((mark) => (
            <span key={mark.cls} style={{ left: mark.at }}>
              {mark.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
