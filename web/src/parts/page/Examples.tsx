// What the "i" of Stats says of each kind of drawing (design/stats.md, "How to read a chart"), with its small example:
// every one of them, and the ones that change with the goal, as their panel shows them.
import { COMPARED, explainMonths, TWO, WEEKDAYS_EXPLAINED, type Explained } from '../../stats/explain';
import { Explanation } from '../../stats/InfoButton';
import { GRID } from '../../correlations/explain';

export const EXPLAINED: readonly Explained[] = [
  { kind: 'line', says: ['thickLine', 'shade', 'dayGap'] },
  { kind: 'fewDays', says: ['dayLine', 'dayGap'] },
  { kind: 'weeks', says: ['weekLine', 'weekBand', 'timeGap', 'between'] },
  { kind: 'capsules', says: ['capsule', 'heightAndGoal', 'goalLine'] },
  { kind: 'capsules', says: ['capsule', 'height', 'between'] },
  { kind: 'capsules', says: ['timeItHappened', 'height', 'floorDot'] },
  { kind: 'soFar', says: ['adds', 'asksWhole', 'crossing'] },
  { kind: 'soFar', says: ['adds'] },
  { kind: 'dots', says: ['largeDot', 'smallDot', 'noDot'] },
  { kind: 'without', says: ['emptyRing', 'colouredRing', 'ringBand'] },
  { kind: 'levels', says: ['glass', 'noCircle'] },
  { kind: 'columns', says: ['column', 'columnHeight', 'tone'] },
  { kind: 'columns', says: ['column', 'columnHeight', 'tone', 'emptyPart'] },
  ...explainMonths(true, true),
  WEEKDAYS_EXPLAINED,
  TWO,
  { kind: 'days', says: ['eachDot', 'whereItIs', 'trend', 'nearTheLine'] },
  { kind: 'blocks', says: ['eachDot', 'whereItIs', 'moreDots', 'shortLine'] },
  { kind: 'groups', says: ['split', 'groupDot', 'halfOfDays'] },
  { kind: 'groups', says: ['split', 'groupDot'] },
  { kind: 'sides', says: ['sameAnswer', 'compareHeight'] },
  COMPARED,
  GRID,
];

export const Examples = () => (
  <section className="group" aria-label="How to read a chart">
    <h2>How to read a chart</h2>
    <div className="examples">
      {EXPLAINED.map((part) => (
        <div className="on-card" key={part.kind + part.says.join()}>
          <Explanation parts={[part]} titled />
        </div>
      ))}
    </div>
  </section>
);
