// The small made-up example of each kind of drawing (docs/specs/design/stats.md, "How to read a chart"), with the
// page's own colours, so it is right in every look. It shows only what its sentences name. A screen reader has the
// sentences: all of it is hidden from it. The numbers are these, written here: never the user's.
import type { CSSProperties, ReactNode } from 'react';
import { Dot } from '../charts/DayCalendar';
import { Water } from '../charts/Water';
import { StatusSign } from '../components/StatusMark';
import { corrFill } from '../correlations/pairs';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { FILL_POWER, partTone } from '../metrics/levels';
import type { Status } from '../stats';
import { fmt, WEEKDAYS, weekdayLetter } from '../util';
import type { DotKind } from './calendar';
import type { Explained, Kind } from './explain';
import { TONE, levelColor, toneColor } from './tones';

export function ExplainExample({ of }: { of: Explained }) {
  const Picture = PICTURES[of.kind];
  return (
    <div className="explain-example" data-kind={of.kind} aria-hidden="true">
      <Picture says={(sentence) => of.says.includes(sentence)} />
    </div>
  );
}

interface PictureProps {
  /** Whether a sentence is there: what it names is drawn only then. */
  says: (sentence: string) => boolean;
}

const word = (key: string) => t('explain.example.' + key);

/** Drawn in its own units, as wide as its place. */
const Svg = ({ wide, high, children }: { wide: number; high: number; children: ReactNode }) => (
  <svg viewBox={`0 0 ${wide} ${high}`} focusable="false">
    {children}
  </svg>
);

const Words = (p: {
  x: number;
  y: number;
  at?: 'start' | 'middle' | 'end';
  fill?: string;
  bold?: boolean;
  children: ReactNode;
}) => (
  <text x={p.x} y={p.y} textAnchor={p.at ?? 'middle'} fill={p.fill ?? 'var(--quiet)'} fontWeight={p.bold ? 600 : 400}>
    {p.children}
  </text>
);

const Curve = ({ d, stroke = 'var(--main)', wide = 3.4 }: { d: string; stroke?: string; wide?: number }) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={wide} strokeLinecap="round" strokeLinejoin="round" />
);

const DottedLine = ({ y, to }: { y: number; to: number }) => (
  <path d={`M1 ${y}H${to}`} stroke="var(--text)" strokeWidth={1.8} strokeLinecap="round" strokeDasharray="0.1 5.5" />
);

// ------------------------------------------------------------ a line

/** Where "stay between" is, behind a line. */
const Between = ({ says }: PictureProps) =>
  says('between') ? <rect y={30} width={220} height={24} rx={4} fill="var(--main)" fillOpacity={0.16} /> : null;

/** Two stretches of days: where the shape and the line break is a gap. */
const DAYS = 'M0 66C11 66 11 40 22 40C33 40 33 52 44 52C55 52 55 24 66 24C77 24 77 58 88 58C99 58 99 34 110 34V96H0Z';
const DAYS_AFTER = 'M154 16C165 16 165 36 176 36C187 36 187 22 198 22C209 22 209 42 220 42V96H154Z';
const ALL_DAYS =
  'M0 66C11 66 11 40 22 40C33 40 33 52 44 52C55 52 55 24 66 24C77 24 77 58 88 58C99 58 99 34 110 34C121 34 121 46 132 46C143 46 143 16 154 16C165 16 165 36 176 36C187 36 187 22 198 22C209 22 209 42 220 42V96H0Z';

function LineOfDays({ says }: PictureProps) {
  const average =
    'M0 58C27.5 58 27.5 46 55 46C82.5 46 82.5 42 110 42C137.5 42 137.5 34 165 34C192.5 34 192.5 30 220 30';
  return (
    <Svg wide={220} high={96}>
      <Between says={says} />
      <path d={says('dayGap') ? DAYS + DAYS_AFTER : ALL_DAYS} fill="var(--main)" fillOpacity={0.46} />
      <Curve d={average} stroke="var(--card)" wide={6.4} />
      <Curve d={average} />
    </Svg>
  );
}

const FEW_DAYS = [
  [12, 62],
  [48, 40],
  [84, 52],
  [156, 30],
  [208, 44],
] as const;

function FewDays({ says }: PictureProps) {
  return (
    <Svg wide={220} high={96}>
      <Between says={says} />
      <Curve d={says('dayGap') ? 'M12 62L48 40L84 52M156 30L208 44' : 'M12 62L48 40L84 52L156 30L208 44'} />
      {FEW_DAYS.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={4.5} fill="var(--main)" />
      ))}
    </Svg>
  );
}

function LineOfWeeks({ says }: PictureProps) {
  const gap = says('timeGap');
  const before = 'M4 58C22 58 22 46 40 46C58 46 58 52 76 52C94 52 94 40 112 40';
  const after = 'M148 36C166 36 166 44 184 44C200 44 200 30 216 30';
  return (
    <Svg wide={220} high={96}>
      <Between says={says} />
      <path
        d={
          'M4 40C22 40 22 26 40 26C58 26 58 34 76 34C94 34 94 20 112 20L112 62C94 62 94 74 76 74C58 74 58 66 40 66C22 66 22 80 4 80Z' +
          'M148 16C166 16 166 26 184 26C200 26 200 12 216 12L216 52C200 52 200 64 184 64C166 64 166 58 148 58Z' +
          (gap ? '' : 'M112 20C130 20 130 16 148 16L148 58C130 58 130 62 112 62Z')
        }
        fill="var(--main)"
        fillOpacity={0.18}
      />
      <Curve d={gap ? before + after : before + 'C130 40 130 36 148 36' + after.slice(7)} />
    </Svg>
  );
}

// ------------------------------------------------------------ what adds up

const HEIGHTS = [30, 52, 0, 66, 24, 80, 44];
/** Where the goal is, in the same units. */
const GOAL = 48;

function Capsules({ says }: PictureProps) {
  const goal = says('goalLine');
  const tone = (h: number) => (goal ? (h >= GOAL ? TONE.strong + 0.16 : TONE.pale / 2) : h / Math.max(...HEIGHTS));
  return (
    <Svg wide={220} high={96}>
      {says('between') ? <rect y={26} width={220} height={24} rx={4} fill="var(--main)" fillOpacity={0.16} /> : null}
      {HEIGHTS.map((h, i) =>
        h ? (
          <rect key={i} x={8 + 31 * i} y={92 - h} width={18} height={h} rx={9} style={{ fill: toneColor(tone(h)) }} />
        ) : (
          <circle key={i} cx={17 + 31 * i} cy={90} r={2.2} fill="var(--outline)" />
        ),
      )}
      {goal ? <DottedLine y={92 - GOAL} to={219} /> : null}
    </Svg>
  );
}

function SoFar({ says }: PictureProps) {
  const total = 'M2 92L40 80L80 66L120 50L160 34L218 14';
  const line = says('crossing');
  return (
    <Svg wide={220} high={96}>
      <path d={total + 'V96H2Z'} fill="var(--main)" fillOpacity={0.28} />
      <Curve d={total} wide={3.2} />
      {line ? <DottedLine y={34} to={219} /> : null}
      {line ? <circle cx={160} cy={34} r={5} fill="var(--card)" stroke="var(--main)" strokeWidth={2.6} /> : null}
    </Svg>
  );
}

/** Three weeks or months in tones: the levels of a month, the first of them empty where it is something that happened. */
const PARTS = [
  [22, 16, 10, 0],
  [12, 20, 0, 12],
  [30, 10, 14, 8],
  [0, 24, 18, 0],
  [16, 12, 22, 20],
];

function Columns({ says }: PictureProps) {
  const empty = says('emptyPart');
  const tones = empty ? [null, partTone(0, 3), partTone(1, 3), 1] : [0, 1, 2, 3].map((i) => partTone(i, 4));
  return (
    <Svg wide={220} high={96}>
      {PARTS.map((parts, i) => {
        let top = 92;
        return parts.map((h, k) => {
          if (!h) return null;
          top -= h;
          const tone = tones[k]!;
          const [at, high] = [top + 1, h - 2];
          return (
            <rect
              key={i + ' ' + k}
              x={13 + 42 * i}
              y={at}
              width={26}
              height={high}
              rx={Math.min(5, high / 2)}
              style={{ fill: levelColor(tone) }}
              stroke={tone === null ? 'var(--glass)' : undefined}
              strokeWidth={1.6}
            />
          );
        });
      })}
    </Svg>
  );
}

// ------------------------------------------------------------ a mark a day

/** Some days as the calendar draws them, a week a row; `joined` is on the band with the day before it. */
function Days({ rows }: { rows: readonly (readonly [DotKind, number?, joined?: boolean][])[] }) {
  return (
    <div className="explain-days">
      {rows.flat().map(([dot, size, joined], i) => (
        <span key={i} className="daycell" data-joined={joined || undefined}>
          <Dot dot={dot} size={size} />
        </span>
      ))}
    </div>
  );
}

const Yes: [DotKind, number] = ['full', 1];
const No: [DotKind] = ['tiny'];
const Nothing: [DotKind] = ['none'];
const Without: [DotKind] = ['clean'];
const WithoutToo: [DotKind, number, boolean] = ['clean', 0, true];
const Slip: [DotKind, number] = ['slip', 1];

const Dots = () => (
  <Days
    rows={[
      [Yes, Yes, No, Yes, No, No, Yes],
      [No, Yes, Yes, Yes, Nothing, Yes, No],
      [Yes, No, Nothing, Yes, Yes, Yes, No],
    ]}
  />
);

const DaysWithout = () => (
  <Days
    rows={[
      [Without, WithoutToo, WithoutToo, WithoutToo, Slip, Without, WithoutToo],
      [Without, WithoutToo, WithoutToo, WithoutToo, WithoutToo, WithoutToo, WithoutToo],
      [Slip, Without, WithoutToo, WithoutToo, WithoutToo, Slip, Without],
    ]}
  />
);

/** Four levels, each as full as the app fills it, and a week of them with a day with nothing logged. */
function Levels() {
  const level = (at: number): [DotKind, number] => ['level', (at / 3) ** FILL_POWER];
  return (
    <>
      <div className="explain-levels">
        {['none', 'low', 'medium', 'high'].map((name, i) => (
          <span key={name}>
            <Dot dot="level" size={level(i)[1]} />
            {word(name)}
          </span>
        ))}
      </div>
      <Days rows={[[level(1), level(0), level(2), Nothing, level(3), level(1), level(2)]]} />
    </>
  );
}

// ------------------------------------------------------------ months and weekdays

const STATES: readonly (readonly [Status, number, incomplete?: boolean])[] = [
  ['ok', 3.4],
  ['low', 2.6],
  ['far', 1.2],
  ['ok', 3.1, true],
];

const Months = () => (
  <div className="explain-months">
    {STATES.map(([status, v, incomplete]) => (
      <span key={v} className={'mcell s-' + status} data-incomplete={incomplete}>
        <StatusSign status={status} side="below" />
        <span className="mcell-n">{fmt(v)}</span>
      </span>
    ))}
  </div>
);

const WAVES = [
  [0.12, 0.2, 0.08, 0.16, 0.1],
  [0.44, 0.58, 0.4, 0.52, 0.5],
  [0.9, 0.97, 0.84, 0.95, 0.88],
];

const MonthsOfWater = () => (
  <div className="explain-months">
    {WAVES.map((points, i) => (
      <span key={i} className="mcell is-water">
        <Water points={points} />
      </span>
    ))}
  </div>
);

const Weekdays = () => (
  <Svg wide={300} high={130}>
    {[40, 83, 45, 50, 13, 38, 42].map((h, i) => (
      <g key={i}>
        <rect x={10 + 41 * i} y={6} width={28} height={100} rx={8} fill="var(--track)" />
        <rect
          x={10 + 41 * i}
          y={106 - h}
          width={28}
          height={h}
          rx={Math.min(8, h / 2)}
          style={{ fill: i === 1 ? 'var(--main)' : toneColor(TONE.pale) }}
        />
        <Words x={24 + 41 * i} y={125}>
          {weekdayLetter(WEEKDAYS[i]!)}
        </Words>
      </g>
    ))}
    <path d="M4 62H296" stroke="var(--text)" strokeWidth={1.8} strokeLinecap="round" strokeDasharray="0.1 5.5" />
  </Svg>
);

// ------------------------------------------------------------ two metrics

const Two = () => (
  <Svg wide={300} high={150}>
    {(
      [
        [20, 10, 4],
        [74, 5, 2],
        [128, 0, 0],
      ] as const
    ).map(([y, left, right]) => (
      <g key={y}>
        <path d={`M24 ${y}H264`} stroke="var(--edge)" />
        <Words x={18} y={y + 4} at="end" fill="var(--main)" bold>
          {left}
        </Words>
        <Words x={270} y={y + 4} at="start" fill="var(--compared-words)" bold>
          {right}
        </Words>
      </g>
    ))}
    <Curve
      stroke="var(--compared)"
      d="M30 74C52.5 74 52.5 101 75 101C97.5 101 97.5 72 120 72C142.5 72 142.5 30 165 30C187.5 30 187.5 88 210 88C234 88 234 101 258 101"
    />
    <Curve d="M30 60C52.5 60 52.5 38 75 38C97.5 38 97.5 66 120 66C142.5 66 142.5 92 165 92C187.5 92 187.5 52 210 52C234 52 234 34 258 34" />
    <Words x={0} y={148} at="start" fill="var(--main)" bold>
      {word('mood')}
    </Words>
    <Words x={300} y={148} at="end" fill="var(--compared-words)" bold>
      {word('coffees')}
    </Words>
  </Svg>
);

/** The mood of the days with 0 to 4 coffees, and how many had it. */
const MOODS: readonly (readonly (readonly [mood: number, days: number])[])[] = [
  [[9, 1], [8, 3], [7, 2], [6, 1]],
  [[8, 2], [7, 3], [6, 2]],
  [[7, 2], [6, 2], [5, 3], [3, 1]],
  [[6, 2], [5, 1], [4, 3], [3, 2]],
  [[5, 1], [4, 2], [3, 3], [2, 1]],
]; // prettier-ignore

const averageOf = (list: (typeof MOODS)[number]) =>
  list.reduce((sum, [mood, days]) => sum + mood * days, 0) / list.reduce((sum, [, days]) => sum + days, 0);
const acrossOf = (coffees: number) => 46 + 56 * coffees;
const upOf = (mood: number) => 128 - 11.4 * mood;

function DotsOfDays({ says }: PictureProps) {
  return (
    <Svg wide={300} high={150}>
      <path d="M24 128H294" stroke="var(--outline)" />
      {MOODS.map((list, x) =>
        list.flatMap(([mood, days]) =>
          Array.from({ length: days }, (_, i) => (
            <circle
              key={`${x} ${mood} ${i}`}
              cx={acrossOf(x) + (i - (days - 1) / 2) * 9.5}
              cy={upOf(mood)}
              r={3.8}
              fill="var(--main)"
              fillOpacity={0.72}
            />
          )),
        ),
      )}
      {says('trend') ? <Curve d={`M36 ${upOf(7.9)}L284 ${upOf(3)}`} stroke="var(--box-sum)" wide={6.4} /> : null}
      {says('trend') ? <Curve d={`M36 ${upOf(7.9)}L284 ${upOf(3)}`} /> : null}
      {says('shortLine')
        ? MOODS.map((list, x) => <Curve key={x} d={`M${acrossOf(x) - 20} ${upOf(averageOf(list))}h40`} />)
        : null}
      <circle cx={acrossOf(3)} cy={upOf(5)} r={7} fill="var(--card)" stroke="var(--text)" strokeWidth={3} />
      <g className="explain-marked">
        <Words x={acrossOf(3)} y={upOf(7.1)} fill="var(--text)" bold>
          {word('marked')}
        </Words>
      </g>
      {[0, 1, 2, 3, 4].map((n) => (
        <Words key={n} x={acrossOf(n)} y={146}>
          {n}
        </Words>
      ))}
      <Words x={0} y={upOf(10) + 4} at="start">
        10
      </Words>
      <Words x={6} y={126} at="start">
        0
      </Words>
    </Svg>
  );
}

const GROUPS = [34, 44, 58, 70, 88];

function Groups({ says }: PictureProps) {
  const at = GROUPS.map((y, i) => [36 + 57 * i, y] as const);
  const through = (by: number) =>
    at.map(([x, y], i) => (i ? `C${x - 28.5} ${GROUPS[i - 1]! + by} ${x - 28.5} ${y + by} ${x} ${y + by}` : `M${x} ${y + by}`)).join(''); // prettier-ignore
  const back = [...at].reverse();
  const low = back
    .map(([x, y], i) =>
      i ? `C${x + 28.5} ${back[i - 1]![1] + 18} ${x + 28.5} ${y + 18} ${x} ${y + 18}` : `L${x} ${y + 18}`,
    ) // prettier-ignore
    .join('');
  return (
    <Svg wide={300} high={130}>
      {says('halfOfDays') ? <path d={through(-18) + low + 'Z'} fill="var(--main)" fillOpacity={0.18} /> : null}
      <Curve d={through(0)} wide={3.2} />
      {at.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={5} fill="var(--main)" />
      ))}
      <Words x={2} y={126} at="start">
        {word('lessCoffee')}
      </Words>
      <Words x={298} y={126} at="end">
        {word('moreCoffee')}
      </Words>
    </Svg>
  );
}

const Sides = () => (
  <Svg wide={300} high={130}>
    {(
      [
        [92, 62, 'no'],
        [208, 38, 'yes'],
      ] as const
    ).map(([x, y, answer]) => (
      <g key={answer}>
        <rect x={x - 34} y={y - 18} width={68} height={40} rx={8} fill="var(--main)" fillOpacity={0.18} />
        <Curve d={`M${x - 34} ${y}h68`} wide={3.5} />
        <Words x={x} y={126}>
          {word(answer)}
        </Words>
      </g>
    ))}
    <path d="M24 106H276" stroke="var(--outline)" />
  </Svg>
);

/** Five days of two metrics, each above or below its usual: on four of them they go opposite ways. */
const COMPARED_DAYS = [
  ['usualCoffees', 'compared', [1, 0, 1, 0, 0]],
  ['usualMood', 'main', [0, 1, 0, 0, 1]],
] as const;

const Compared = () => (
  <table>
    <caption>{word('usual')}</caption>
    <tbody>
      <tr>
        <td />
        {[0, 1, 2, 3, 4].map((i) => (
          <td key={i}>{weekdayLetter(i)}</td>
        ))}
      </tr>
      {COMPARED_DAYS.map(([name, colour, days]) => (
        <tr key={name}>
          <td>{word(name)}</td>
          {days.map((above, i) => (
            <td key={i} style={{ color: `var(--${colour})` } as CSSProperties}>
              <UiIcon name={above ? 'arrow-up' : 'arrow-down'} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

const LINKS = [[0.9], [-0.5, 0.3], [0.2, -0.85, 0.6], [-0.3, 0.5, -0.15, 0.95]];

const Pairs = () => (
  <Svg wide={220} high={104}>
    {LINKS.map((row, y) =>
      row.map((r, x) => (
        <rect
          key={`${x} ${y}`}
          x={58 + 26 * x}
          y={2 + 26 * y}
          width={23}
          height={23}
          rx={6}
          style={{ fill: corrFill(r, false) }}
          stroke="var(--edge)"
        />
      )),
    )}
  </Svg>
);

const PICTURES: Record<Kind, (p: PictureProps) => ReactNode> = {
  line: LineOfDays,
  fewDays: FewDays,
  weeks: LineOfWeeks,
  capsules: Capsules,
  soFar: SoFar,
  dots: Dots,
  without: DaysWithout,
  levels: Levels,
  columns: Columns,
  months: Months,
  water: MonthsOfWater,
  weekdays: Weekdays,
  two: Two,
  days: DotsOfDays,
  blocks: DotsOfDays,
  groups: Groups,
  sides: Sides,
  compared: Compared,
  pairs: Pairs,
};
