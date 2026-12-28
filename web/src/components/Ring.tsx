// How a goal is going, in the 44 px place at the start of a row or a card: the ring, with the metric's icon inside in its
// category's colour (`--cat`, from metricVars around it), and, in the same place, the small drawing of a metric without a
// goal. Drawings say nothing to a screen reader: what they mean is always in words beside them, RingStatus first.
import { Icon } from '../icons/Icon';
import { iconShapes } from '../icons/icons';
import type { UiIconName } from '../icons/interface';
import { UiIcon } from '../icons/UiIcon';
import { t } from '../i18n';
import { LAST_DAYS, type LastDays } from '../metrics/lastDays';
import { isPast, type Ring, type RingDrawing, type RingState } from '../metrics/ring';
import { PAST_LIMIT } from '../stats';
import { glassPath } from './glass';
import { MAIN, PLACE, ringArcs, SECOND, THIN, type Arc } from './ringArcs';

const MIDDLE = PLACE / 2;

/** The sign of each state: with its word it says the state without the colour. */
export const RING_SIGNS: Record<RingState, UiIconName> = {
  going: 'arrow-up',
  behind: 'arrow-down',
  far: 'chevrons-down',
  met: 'circle-check',
  ideal: 'star',
  missed: 'minus',
};

/** The sign of a state, or a passed limit's own. */
export const ringSign = (state: RingState, past: boolean): UiIconName => (past ? PAST_LIMIT : RING_SIGNS[state]);

/** What a ring's words need of it. */
type RingSaid = Pick<Ring, 'state' | 'idealSoFar' | 'goal'>;

/** A state in words: "Going well", or "At the ideal so far" for an average that would reach it if it ended now. */
const ringWord = (ring: RingSaid): string =>
  ring.idealSoFar ? t('ring.idealSoFar') : t('ring.state.' + (isPast(ring) ? 'past' : ring.state));

/** The state's sign and word together, the sign in the state's colour; nothing for a goal nobody judges yet. */
export function RingStatus({ ring }: { ring: RingSaid }) {
  if (ring.state === null) return null;
  return (
    <span className="ring-status" data-state={ring.state}>
      <UiIcon name={ringSign(ring.state, isPast(ring))} lead />
      {ringWord(ring)}
    </span>
  );
}

export function GoalRing({ ring, icon }: { ring: RingDrawing; icon: string | null }) {
  const { main, second, needle } = ringArcs(ring);
  return (
    <span className="ring" data-state={ring.state ?? 'none'} data-shape={ring.shape}>
      <svg viewBox={`0 0 ${PLACE} ${PLACE}`} aria-hidden="true" focusable="false">
        {main.map((arc, i) => (
          <ArcLine
            key={'main-' + nameOf(arc, i, main)}
            arc={arc}
            radius={MAIN.radius}
            width={arc.thin ? THIN : MAIN.width}
          />
        ))}
        {second.map((arc, i) => (
          <ArcLine key={'second-' + nameOf(arc, i, second)} arc={arc} radius={SECOND.radius} width={SECOND.width} />
        ))}
        {needle === null ? null : <Needle at={needle} />}
      </svg>
      <Middle icon={icon} />
    </span>
  );
}

/** The metric's icon, or a dot in its category's colour for one without (or with one this version doesn't offer). */
const Middle = ({ icon }: { icon: string | null }) =>
  iconShapes(icon) ? <Icon name={icon} className="in-place" /> : <i className="in-place dot" aria-hidden="true" />;

/** An arc's own name in its ring, the same however far it goes: the track of a part, and what fills it, stay what they are. */
const nameOf = (arc: Arc, i: number, arcs: readonly Arc[]): string => {
  const part = arcs.slice(0, i).filter((a) => a.tone === 'track').length;
  return arc.tone === 'track' ? 'track' + part : 'fill' + Math.max(part - 1, 0);
};

/**
 * An arc from a place on the turn, with round ends, which a whole track doesn't need. It is a dash as long as the arc, so
 * parts.css can take it from one length to the next; one that goes on past the top is turned to where it starts.
 */
function ArcLine({ arc, radius, width }: { arc: Arc; radius: number; width: number }) {
  const whole = arc.length >= 1;
  const turned = !whole && arc.from + arc.length > 1.001;
  return (
    <circle
      cx={MIDDLE}
      cy={MIDDLE}
      r={radius}
      data-tone={arc.tone}
      strokeWidth={width}
      strokeLinecap={whole ? 'butt' : 'round'}
      pathLength={1}
      strokeDasharray={`${whole ? 1.01 : arc.length} 2`}
      strokeDashoffset={turned ? 0 : -arc.from}
      transform={`rotate(${(turned ? arc.from * 360 : 0) - 90} ${MIDDLE} ${MIDDLE})`}
    />
  );
}

/** A short pointer across the arc, so the icon keeps the middle. It turns by the top, never through the opening below. */
function Needle({ at }: { at: number }) {
  const line = { x1: MIDDLE, x2: MIDDLE, y1: 9.5, y2: 1.8 };
  return (
    <g className="needle-turn" style={{ rotate: (at < 0.5 ? at + 1 : at) + 'turn' }}>
      <line {...line} className="needle-edge" />
      <line {...line} className="needle" />
    </g>
  );
}

/** Where the days of a small drawing go across the place, and how big a dot gets. */
const DOT = { most: 2.7, least: 0.9 };
const across = (at: number) => 3.2 + (at * (PLACE - 6.4)) / (LAST_DAYS - 1);

/**
 * The last days of a metric without a goal, under its icon: a curve, or a dot a day. In the palette's main colour. With
 * no day to draw yet, its icon alone, in the middle as in a ring.
 */
export function SmallDrawing({ days, icon: name }: { days: LastDays; icon: string | null }) {
  const icon = iconShapes(name) ? name : null;
  // With an icon the drawing has the lower half; without one, the middle.
  const [top, bottom] = icon ? [25, 41] : [12, 32];
  const none = !days.marks.length;
  const middle = (top + bottom) / 2 + (icon ? 2 : 0);
  return (
    <span className="ring small" data-shape={days.kind} data-none={none || undefined}>
      <svg viewBox={`0 0 ${PLACE} ${PLACE}`} aria-hidden="true" focusable="false">
        {days.kind === 'curve' ? (
          <Curve days={days} top={top} bottom={bottom} />
        ) : (
          days.marks.map(({ at, size }) =>
            days.kind === 'levels' ? (
              <g key={at}>
                <circle className="level" cx={across(at)} cy={middle} r={DOT.most - 0.4} />
                {size > 0 ? <path className="day" d={glassPath(across(at), middle, DOT.most - 0.4, size)} /> : null}
              </g>
            ) : (
              <circle
                key={at}
                className="day"
                cx={across(at)}
                cy={middle}
                r={size > 0 ? DOT.least + 0.5 + (DOT.most - DOT.least - 0.5) * size : DOT.least}
              />
            ),
          )
        )}
      </svg>
      {icon ? <Icon name={icon} className="in-place" /> : none ? <i className="dot" aria-hidden="true" /> : null}
    </span>
  );
}

/** A line through the days there are, dotted over the ones with no value, its soft shade under it and the newest marked. */
function Curve({ days: { marks }, top, bottom }: { days: LastDays; top: number; bottom: number }) {
  const points = marks.map(({ at, size }) => [across(at), bottom - size * (bottom - top)] as const);
  const last = points.at(-1);
  if (!last) return null;
  const place = ([x, y]: readonly [number, number]) => x.toFixed(2) + ' ' + y.toFixed(2);
  const line = 'M' + points.map(place).join(' L');
  // From each day to the next one there is: a day in between with no value is not a value on the way.
  const steps = (gap: boolean) =>
    points
      .slice(1)
      .flatMap((p, i) => (marks[i + 1]!.at - marks[i]!.at > 1 === gap ? [`M${place(points[i]!)} L${place(p)}`] : []))
      .join(' ');
  const [solid, dotted] = [steps(false), steps(true)];
  const floor = bottom + 2;
  return (
    <>
      {points.length > 1 ? (
        <>
          <path
            className="shade"
            d={`${line} L${last[0].toFixed(2)} ${floor} L${points[0]![0].toFixed(2)} ${floor} Z`}
          />
          {solid ? <path className="curve" d={solid} /> : null}
          {dotted ? <path className="curve is-gap" d={dotted} /> : null}
        </>
      ) : null}
      <circle className="day" cx={last[0]} cy={last[1]} r={2} />
    </>
  );
}
