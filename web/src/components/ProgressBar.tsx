// Progress toward a goal, under a Log card and on a Stats card: nothing when the metric has no goal.
import type { Stat } from '../stats';
import { meterOf } from './meter';

export function ProgressBar({ stat }: { stat: Stat }) {
  const meter = meterOf(stat);
  if (!meter) return null;
  return (
    <div className="meter" role="presentation">
      <div className="track">
        <i className={'fill f-' + stat.status} style={{ width: meter.fill }} />
        {meter.marks.map((mark) => (
          <b key={mark.cls} className={'tick t-' + mark.cls} style={{ left: mark.at }} />
        ))}
      </div>
      <div className="ticks">
        {meter.marks.map((mark) => (
          <span key={mark.cls} style={{ left: mark.at }}>
            {mark.label}
          </span>
        ))}
      </div>
    </div>
  );
}
