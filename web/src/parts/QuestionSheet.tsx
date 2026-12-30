// The app's own questions as they look (design.md, "The app's own questions"): a sheet with what will happen and two
// buttons, the safe one with the focus. `Questions` draws the one that `ask` asks, over anything else that is open; the
// page has it once. A question with more in it than words ("Start my own") is a `QuestionSheet` of its own.
import { useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { Named } from '../components/Named';
import { t } from '../i18n';
import { answer, getQuestion, subscribeQuestion, type Reply } from './ask';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { useOver } from './useOver';

interface QuestionProps {
  title: string;
  children: ReactNode;
  /** The word of the safe way out: "Cancel" when nothing says it better. */
  safe?: string;
  /** The safe way out: its button, Escape, the cross and the browser's Back. */
  onSafe: () => void;
  /** The button that does it. */
  action: ReactNode;
  /** What it started is running: the safe way out waits. */
  busy?: boolean;
}

function Look({ title, children, safe, onSafe, action, busy = false }: QuestionProps) {
  const leave = () => {
    if (!busy) onSafe();
  };
  return (
    <Sheet
      title={title}
      question
      onClose={leave}
      foot={
        <>
          <Button data-first disabled={busy} onClick={leave}>
            {safe ?? t('common.cancel')}
          </Button>
          {action}
        </>
      }
    >
      {children}
    </Sheet>
  );
}

export function QuestionSheet(props: QuestionProps) {
  useOver(() => (props.busy ? undefined : props.onSafe()), { question: true });
  return <Look {...props} />;
}

export function Questions() {
  const asked = useSyncExternalStore(subscribeQuestion, getQuestion);
  if (!asked) return null;
  const said = (
    <p>
      <Named text={asked.text} names={asked.names ?? []} />
    </p>
  );
  // The second press of a double one that opened the question isn't an answer to it.
  const press = (reply: Reply) => (e: MouseEvent) => e.detail < 2 && answer(reply);
  if ('ways' in asked)
    return (
      <Sheet
        key={asked.id}
        title={asked.title}
        question
        onClose={() => answer(null)}
        foot={
          <>
            <Button data-first onClick={press('yes')}>
              {asked.ways[0]}
            </Button>
            <Button onClick={press('second')}>{asked.ways[1]}</Button>
          </>
        }
      >
        {said}
      </Sheet>
    );
  return (
    <Look
      key={asked.id}
      title={asked.title}
      safe={asked.safe}
      onSafe={() => answer(null)}
      action={
        <Button kind="danger" onClick={press('yes')}>
          {asked.action}
        </Button>
      }
    >
      {said}
    </Look>
  );
}
