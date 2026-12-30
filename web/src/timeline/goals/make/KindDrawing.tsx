// What each way of measuring a goal looks like, still and small: pieces, a way with where it is on it, results around
// their number, a list half ticked, and one tick.
import type { YearGoalKind } from '../../../model/types';

const TICK = 'm-4.5 0.4 3 3 6-6.4';

export function KindDrawing({ kind }: { kind: YearGoalKind }) {
  return (
    <svg className="cr-drawing mk-drawing" viewBox={kind === 'once' ? '0 0 34 34' : '0 0 92 28'} aria-hidden="true">
      {kind === 'sum'
        ? [0, 1, 2, 3, 4].map((i) => (
            <rect key={i} className={i < 3 ? 'full' : 'soft'} x={i * 19.2} y="6.5" width="15" height="15" rx="6" />
          ))
        : null}
      {kind === 'value' ? (
        <>
          <path className="track" d="M4 14h84" />
          <path className="line" d="M4 14h51" />
          <circle className="knob" cx="55" cy="14" r="9" />
        </>
      ) : null}
      {kind === 'average' ? (
        <>
          <path className="track is-thin" d="M2 14h88" />
          {[20, 44, 74].map((x) => (
            <circle key={x} className="full" cx={x} cy="14" r="6" />
          ))}
          <path className="mark" d="M58.5 3.5v21" />
        </>
      ) : null}
      {kind === 'checklist' ? (
        <>
          {[12, 42].map((x) => (
            <g key={x} transform={`translate(${x} 14)`}>
              <circle className="full" r="12" />
              <path className="on" d={TICK} />
            </g>
          ))}
          <circle className="empty" cx="72" cy="14" r="11.2" />
        </>
      ) : null}
      {kind === 'once' ? (
        <g transform="translate(17 17)">
          <circle className="full" r="17" />
          <path className="on" transform="scale(1.45)" d={TICK} />
        </g>
      ) : null}
    </svg>
  );
}
