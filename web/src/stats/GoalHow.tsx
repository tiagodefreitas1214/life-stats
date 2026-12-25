// How a goal went in the range, in one line: its sign and its word, then its numbers. While the range lies inside one
// period still running it is the Log's own word ("Behind"), as the ring on the card is the Log's.
import { RingStatus } from '../components/Ring';
import { StatusMark, StatusSign } from '../components/StatusMark';
import type { Ring } from '../metrics/ring';
import type { Headline } from './headline';

export function GoalHow({ goal, running }: { goal: NonNullable<Headline['goal']>; running: Ring | null }) {
  const { mark, how, said } = goal;
  const word = running ? (
    running.state && <RingStatus ring={running} />
  ) : mark ? (
    <span className={'sign s-' + mark.status}>{said ? <StatusSign {...mark} /> : <StatusMark {...mark} />}</span>
  ) : null;
  return (
    <>
      {word ? <b>{word}</b> : null}
      {word && how && (running || !said) ? ' · ' : null}
      {how}
    </>
  );
}
