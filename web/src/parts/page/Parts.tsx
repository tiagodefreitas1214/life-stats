// Every part of the interface in every state it has (design.md, "Parts and movement"). What the mouse or the keyboard
// would show is drawn with data-show, which parts.css answers for this page alone; everything else is the real part,
// and works.
import { useState, type ComponentProps, type ReactNode } from 'react';
import { TestMetric } from '../../testing/metric';
import { CatDot } from '../../components/CatDot';
import { Icon } from '../../icons/Icon';
import type { MetricVersionRow } from '../../model/types';
import { ask, type Question } from '../ask';
import { Bar } from '../Bar';
import { Button, IconButton } from '../Button';
import { Calendar, type Dots, type Two } from '../Calendar';
import { Celebration, CelebrationLine } from '../Celebration';
import { Chip, Choice, Options, Switch, Tick, TickLine } from '../choices';
import { DateField } from '../DateField';
import { Field } from '../Field';
import { Menu, MenuItems, type MenuTitle } from '../Menu';
import { OpenRow, OpenRows, StillRow } from '../OpenRow';
import { Questions } from '../QuestionSheet';
import { RowButton, TapButtons } from '../RowButton';
import { Option, Select } from '../Select';
import { Sheet } from '../Sheet';
import { Card, ChartFrame, Empty, Message } from '../surfaces';
import { Examples } from './Examples';
import { MENU } from './menu';
import { Rings } from './Rings';
import { Rows } from './Rows';

const QUESTION: Question = {
  title: 'Discard your changes?',
  text: 'Your changes to Coffee aren’t saved, and they will be lost.',
  names: ['Coffee'],
  action: 'Discard',
  safe: 'Keep editing',
};

const nothing = () => {};

/** A group of one part, each state with its name under it. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="group" aria-label={title}>
      <h2>{title}</h2>
      <div className="states">{children}</div>
    </section>
  );
}
function State({ name, wide, children }: { name: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={'state' + (wide ? ' wide' : '')}>
      {children}
      <span className="statename">{name}</span>
    </div>
  );
}

const STATES = [
  ['Resting', {}],
  ['Pointed at', { 'data-show': 'hover' }],
  ['Pressed', { 'data-show': 'press' }],
  ['Keyboard focus', { 'data-show': 'focus' }],
  ['Off', { disabled: true }],
  ['Saving', { saving: true }],
] as const;

const version = (p: Partial<MetricVersionRow>) => new TestMetric().version('2026-01-01', p);
/** One metric for each way to answer with a button that opens the row, with an answer of its own. */
const ROWS: [string, MetricVersionRow, string][] = [
  ['Amount', version({ type: 'number', unit: 'km' }), '6.5 km'],
  ['Time', version({ type: 'number', unit: 'h', time_format: 'hm' }), '7 h 45'],
  ['Rating', version({ type: 'scale', min: 0, max: 10, step: 1 }), '7'],
  ['Levels', version({ type: 'level' }), 'OK'],
];
const KEPT = version({ type: 'number', unit: 'kg', decimals: 1 });
/** Where a goal is marked under a bar from 0 to 10. */
const GOAL = { marks: [7], words: 'goal 7', low: 'free', high: 'free' } as const;
const ZONE = { marks: [4, 6], words: 'goal 4 to 6', low: 'free', high: 'free' } as const;
const END = { marks: [10], words: 'goal 10', low: 'free', high: 'taken' } as const;
/** A metric counted with +1, in its own step: today's total, logged or only the default, and what +1 can say. */
const TAPS: [string, Partial<MetricVersionRow>, Partial<ComponentProps<typeof TapButtons>>][] = [
  ['+1, none yet', { increment: 1 }, { total: '0', logged: false }],
  ['+1', { increment: 1 }, {}],
  ['+1 of a step', { increment: 250, unit: 'ml' }, { total: '1,250', widest: ['8,888'] }],
  ['+1 of a time', { increment: 0.5, unit: 'h', time_format: 'hm' }, { total: '1 h 30', widest: ['88 h 88'] }],
  ['+1, saving', { increment: 1 }, { saving: 'Saving' }],
  ['+1, at its highest', { increment: 1 }, { full: 'At its highest' }],
];

const TODAY = '2026-12-27';
const TWO: Two = {
  from: '2026-12-10',
  to: '2026-12-22',
  band: { from: '2026-12-10', to: '2026-12-22' },
  says: { from: 'From', to: 'To' },
  onPoint: nothing,
};
const DOTS: Dots = {
  on: () => new Set(['2026-12-09', '2026-12-14', '2026-12-19', '2026-12-22']),
  means: 'Something still to fill in',
};
const WHOSE: MenuTitle = { mark: <CatDot />, name: 'Mind & learning', own: true, line: 'Category · 2 metrics' };

export function Parts() {
  const [on, setOn] = useState(true);
  const [period, setPeriod] = useState('month');
  const [list, setList] = useState('sleep');
  const [option, setOption] = useState<'zero' | 'blank'>('zero');
  const [value, setValue] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  const [second, setSecond] = useState(false);
  const [party, setParty] = useState(false);
  const [day, setDay] = useState('2026-12-22');
  const [late, setLate] = useState('28/12/2026');
  const say = (unit: string) => (n: number) => n + unit;
  return (
    <>
      {(['main', 'calm', 'soft', 'line', 'text', 'danger'] as const).map((kind) => (
        <Group key={kind} title={'Button: ' + kind}>
          {STATES.map(([name, state]) => (
            <State key={name} name={name}>
              <Button kind={kind} {...state}>
                {name === 'Saving' ? 'Saving' : 'Done'}
              </Button>
            </State>
          ))}
          <State name="With an icon">
            <Button kind={kind} icon="plus">
              New metric
            </Button>
          </State>
        </Group>
      ))}
      <Group title="A sign alone">
        {STATES.filter(([, state]) => !('saving' in state)).map(([name, state]) => (
          <State key={name} name={name}>
            <IconButton icon="chevron-left" label="Previous day" {...state} />
          </State>
        ))}
      </Group>
      <Group title="A row's end button">
        {ROWS.map(([name, v, answer]) => (
          <State key={name} name={name}>
            <span className="pair">
              <RowButton metric={name} version={v} answer={null} />
              <RowButton metric={name} version={v} answer={answer} />
            </span>
          </State>
        ))}
        <State name="A default or the last value">
          <RowButton metric="Weight" version={KEPT} answer={null} shows="72.8 kg" />
        </State>
        <State name="Its row open">
          <RowButton metric="Weight" version={KEPT} answer="72.8 kg" open />
        </State>
        {TAPS.map(([name, v, props]) => (
          <State key={name} name={name}>
            <TapButtons
              metric={name}
              version={version({ type: 'number', input: 'increment', ...v })}
              total="3"
              logged
              widest={['88']}
              onTotal={nothing}
              onAdd={nothing}
              {...props}
            />
          </State>
        ))}
        <State name="A long name">
          <RowButton
            metric="Levels"
            version={version({ type: 'level' })}
            answer="A level whose name takes all the forty letters"
          />
        </State>
      </Group>
      <Group title="Field">
        <State name="Resting" wide>
          <Field label="Unit" defaultValue="km" />
        </State>
        <State name="Focused" wide>
          <Field label="Unit" defaultValue="km" data-show="focus" />
        </State>
        <State name="Wrong" wide>
          <Field label="Highest" defaultValue="300" problem="Between 0 and 100" />
        </State>
        <State name="Off, with a hint" wide>
          <Field label="Unit" defaultValue="km" disabled hint="It can't change here" />
        </State>
      </Group>
      <Group title="Tick, switch, chips and choice">
        <State name="Tick, empty">
          <Tick on={false} onChange={nothing} label="Exercise: Done" />
        </State>
        <State name="Tick, full">
          <Tick on={on} onChange={setOn} label="Reading: Done" />
        </State>
        <State name="Tick, off">
          <Tick on={false} onChange={nothing} label="Journal: Done" disabled />
        </State>
        <State name="Tick in a list">
          <TickLine on={on} onChange={setOn}>
            <Icon name="moon" />
            Sleep
          </TickLine>
          <TickLine on={false} onChange={nothing}>
            <Icon name="dumbbell" />
            Exercise
          </TickLine>
        </State>
        <State name="One of a few, each with a line" wide>
          <h4 id="options-asked">What if you log nothing one day?</h4>
          <Options
            labelledBy="options-asked"
            value={option}
            onChange={setOption}
            options={[
              { value: 'zero', name: 'Counts as 0', line: 'It fills itself in when the day ends.' },
              { value: 'blank', name: 'Stays blank', line: 'In Stats it shows no information.' },
            ]}
          />
        </State>
        <State name="Switch, off">
          <Switch on={false} onChange={nothing} label="Remind me" />
        </State>
        <State name="Switch, on">
          <Switch on={on} onChange={setOn} label="Important" />
        </State>
        <State name="Chips">
          <span className="pair">
            <Chip on onClick={nothing}>
              All
            </Chip>
            <Chip on={false} onClick={nothing}>
              Morning
            </Chip>
          </span>
        </State>
        <State name="Choice">
          <Choice
            label="Period"
            options={[
              { value: 'week', text: 'Week' },
              { value: 'month', text: 'Month' },
              { value: 'year', text: 'Year' },
              { value: 'none', text: 'Off', disabled: true },
            ]}
            value={period}
            onChange={setPeriod}
          />
        </State>
      </Group>
      <Group title="List that opens">
        <State name="With its icon">
          <Select label="Metric" value={list} onChange={setList} mark={<Icon name="moon" />}>
            <optgroup label="Body & health">
              <Option value="sleep" text="Sleep" mark={<Icon name="moon" />} />
              <Option value="exercise" text="Exercise" mark={<Icon name="dumbbell" />} />
            </optgroup>
          </Select>
        </State>
        <State name="Nothing chosen">
          <Select label="Compare with" value="" onChange={nothing} quiet>
            <Option value="" text="Compare with…" />
            <Option value="sleep" text="Sleep" />
          </Select>
        </State>
        <State name="In the creator" wide>
          <span className="ed-body">
            <Select label="Category" value="a" onChange={nothing}>
              <Option value="a" text="A name as long as a category of the user's own can be" mark={<CatDot />} />
              <Option value="b" text="Mood" mark={<CatDot />} />
            </Select>
          </span>
        </State>
      </Group>
      <Group title="Bar">
        <State name="With a value" wide>
          <Bar label="Diet" min={0} max={10} step={1} value={7} start={5} onChange={nothing} say={say('')} />
        </State>
        <State name="Before it is touched: this one moves" wide>
          <Bar label="Stress" min={0} max={10} step={1} value={value} start={5} onChange={setValue} say={say('')} />
        </State>
        <State name="Another range" wide>
          <Bar label="Water" min={-2} max={4} step={0.5} value={1.5} start={1} onChange={nothing} say={say(' L')} />
        </State>
        <State name="With a goal" wide>
          <Bar
            label="Mood"
            min={0}
            max={10}
            step={1}
            value={5}
            start={5}
            onChange={nothing}
            say={say('')}
            goal={GOAL}
          />
        </State>
        <State name="With a goal between two" wide>
          <Bar
            label="Calm"
            min={0}
            max={10}
            step={1}
            value={3}
            start={5}
            onChange={nothing}
            say={say('')}
            goal={ZONE}
          />
        </State>
        <State name="With a goal at its end" wide>
          <Bar label="Joy" min={0} max={10} step={1} value={9} start={5} onChange={nothing} say={say('')} goal={END} />
        </State>
        <State name="Off" wide>
          <Bar label="Energy" min={1} max={5} step={1} value={2} start={3} onChange={nothing} say={say('')} disabled />
        </State>
      </Group>
      <Group title="Messages">
        <State name="Something waiting" wide>
          <Message tone="notice" icon="calendar-search" actions={<Button kind="text">Fill in</Button>}>
            2 days to fill in
          </Message>
        </State>
        <State name="All done" wide>
          <Message tone="done">All caught up</Message>
        </State>
        <State name="Done, with Undo" wide>
          <Message tone="undo" actions={<Button kind="text">Undo</Button>}>
            Running is archived.
          </Message>
        </State>
        <State name="Something wrong" wide>
          <Message tone="wrong" actions={<Button kind="text">Retry</Button>}>
            Not saved: the disk is full.
          </Message>
        </State>
        <State name="Nothing here yet" wide>
          <Empty
            icon="chart-column"
            actions={
              <Button kind="main" icon="notebook-pen">
                Go to the Log
              </Button>
            }
          >
            Nothing logged yet. Your numbers show here once you log something.
          </Empty>
        </State>
      </Group>
      <Group title="Card, menu and sheet">
        <State name="Card" wide>
          <Card>
            <strong>Mind &amp; learning</strong>
            <p>A quiet line of text on a card.</p>
            <Button kind="text">See all</Button>
          </Card>
        </State>
        <State name="Lines that open: what each holds now, under its name" wide>
          <OpenRows>
            <OpenRow icon="square-pen" name="Name">
              <span>Coffee</span>
            </OpenRow>
            <OpenRow icon="crosshair" name="Goal">
              <span>3 or fewer a day, every day</span>
            </OpenRow>
            <OpenRow icon="list" name="Lists" />
            <StillRow icon="hash" name="How it is measured">
              <span>Add up to a number. It doesn’t change.</span>
            </StillRow>
          </OpenRows>
        </State>
        <State name="What a menu holds" wide>
          <div className="menu-shown">
            <MenuItems title={WHOSE} items={MENU} />
          </div>
        </State>
        <State name="A menu, a sheet, a question and a celebration">
          <span className="pair">
            <Menu label="Options for Mind & learning" title={WHOSE} items={() => MENU} />
            <Button onClick={() => (setSecond(false), setSheet(true))}>Open the sheet</Button>
            <Button onClick={() => void ask(QUESTION)}>Ask a question</Button>
            <Button onClick={() => setParty(true)}>Celebrate</Button>
          </span>
        </State>
      </Group>
      <Group title="Calendar">
        <State name="A month: its name opens the twelve of the year" wide>
          <div className="on-card">
            <Calendar value={day} today={TODAY} max={TODAY} onPick={setDay} dots={DOTS} />
          </div>
        </State>
        <State name="Two dates, and the band between them" wide>
          <div className="on-card">
            <Calendar value="2026-12-22" today={TODAY} max={TODAY} onPick={nothing} two={TWO} />
          </div>
        </State>
        <State name="A date in a form" wide>
          <div className="on-card">
            <DateField label="Date" value={day} onChange={setDay} today={TODAY} max={TODAY} />
          </div>
        </State>
        <State name="A date that can’t be used" wide>
          <div className="on-card">
            <DateField label="First day" value={late} onChange={setLate} today={TODAY} max={TODAY} />
          </div>
        </State>
      </Group>
      <Group title="Chart frame">
        <State name="Title, number, drawing, legend" wide>
          <ChartFrame
            title="Sleep"
            figure="7 h 32 min"
            about="Average of 30 days"
            controls={<Button kind="soft">Compare</Button>}
            legend={<span>Average</span>}
          >
            <svg viewBox="0 0 300 80" role="img" aria-label="A line">
              <path
                d="M0 60 L60 30 L120 44 L180 18 L240 36 L300 12"
                fill="none"
                stroke="var(--main)"
                strokeWidth="2.4"
              />
            </svg>
          </ChartFrame>
        </State>
      </Group>
      <Rings />
      <Rows />
      <Examples />
      {sheet ? (
        <Sheet
          title={second ? 'Its second page' : 'A sheet'}
          sub="A quiet line under its title"
          onClose={() => setSheet(false)}
          onBack={second ? () => setSecond(false) : undefined}
          foot={
            <>
              <Button onClick={() => setSheet(false)}>Cancel</Button>
              <Button kind="main" onClick={() => setSheet(false)}>
                Save
              </Button>
            </>
          }
        >
          {second ? (
            <p>The arrow, Esc and the browser’s Back go to the first page. Its “Close” closes it all.</p>
          ) : (
            <>
              <Field label="Name" defaultValue="Sleep" />
              <Button onClick={() => setSecond(true)}>To its second page</Button>
            </>
          )}
        </Sheet>
      ) : null}
      {party ? (
        <Celebration
          what="Goal reached"
          sign="trophy"
          name="Read 24 books"
          icon={<Icon name="book-open" />}
          color="var(--color-violet)"
          line="24 books in 10 months, 2 before your day"
          after="You can go on adding until 31 December."
          done="Great!"
          onClose={() => setParty(false)}
        >
          <CelebrationLine icon="milestone" action={<Button kind="text">See</Button>}>
            It is on your Timeline, today
          </CelebrationLine>
        </Celebration>
      ) : null}
      <Questions />
    </>
  );
}
