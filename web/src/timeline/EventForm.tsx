// The one form of an event, a new one or one being changed: what happened, when, its tags and how it affected you. On a
// laptop it is a panel beside the events, which can still be read and used; on a narrower window, a sheet. What is typed
// stays while the window changes size or another section is open, and nothing lets it go without asking first.
import { useEffect, useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { useWide } from '../components/useWide';
import { repository, today } from '../data';
import { t } from '../i18n';
import { MAX_TEXT, MAX_TITLE } from '../model/limits';
import { UiIcon } from '../icons/UiIcon';
import { ask, discardTyped } from '../parts/ask';
import { Button } from '../parts/Button';
import { DateField } from '../parts/DateField';
import { Field } from '../parts/Field';
import { Sheet, SheetHead } from '../parts/Sheet';
import type { EventDraft, TimelineEvent } from '../repository/types';
import { messageOf } from './change';
import { isChanged, problemsOf } from './events';
import { NoticeBar } from '../shell/NoticeBar';
import { useTagPages } from './TagPages';
import { tagsThere, TagWords } from './tags';
import { setEventUnsaved } from './unsaved';

/** What the page asks of the form that is open. */
export interface EventFormHandle {
  /** Whether it may close: asked first with something typed, and never while it is being saved. */
  mayLeave: () => Promise<boolean>;
  focus: () => void;
}

interface EventFormProps {
  ref: Ref<EventFormHandle>;
  /** The event to change; null for a new one. */
  event: TimelineEvent | null;
  /** The Timeline is the open section: a sheet only stands over it. */
  visible: boolean;
  onClose: () => void;
  onSaved: (ev: TimelineEvent) => void;
}

export function EventForm({ ref, event, visible, onClose, onSaved }: EventFormProps) {
  const wide = useWide();
  const id = useId();
  const [first] = useState<EventDraft>(() =>
    event
      ? { day: event.day, title: event.title, text: event.text, tags: event.tags }
      : { day: today(), title: '', text: '', tags: [] },
  );
  const [draft, setDraft] = useState(first);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const change = (patch: Partial<EventDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setFailed('');
  };

  const typed = isChanged(draft, first);
  useEffect(() => {
    setEventUnsaved(typed);
    return () => setEventUnsaved(false);
  }, [typed]);

  const tags = useTagPages({
    several: true,
    selected: draft.tags,
    onChange: (chosen) => change({ tags: chosen }),
    kept: first.tags,
  });
  const mayLeave = async () => !saving && (!(typed || tags.typed) || (await ask(discardTyped())));
  const close = async () => {
    if (await mayLeave()) onClose();
  };
  const focus = (box: 'title' | 'day') => document.getElementById(`${id}-${box}`)?.focus();
  useImperativeHandle(ref, () => ({ mayLeave, focus: () => focus('title') }));

  const problems = problemsOf(draft, today());
  const save = async () => {
    setTried(true);
    if (problems.title || problems.day) return focus(problems.title ? 'title' : 'day');
    setSaving(true);
    try {
      // One that was deleted meanwhile isn't there to put.
      const clean = { ...draft, title: draft.title.trim(), text: draft.text.trim(), tags: tagsThere(draft.tags) };
      onSaved(await (event ? repository().updateEvent(event.id, clean) : repository().createEvent(clean)));
    } catch (e) {
      setSaving(false);
      setFailed(t('common.notSaved', { message: messageOf(e) }));
    }
  };

  const shown: Shown = {
    title: t(event ? 'timeline.editEvent' : 'timeline.new'),
    onClose: () => void close(),
    foot: (
      <>
        {failed ? (
          <p className="field-problem" role="alert">
            <UiIcon name="triangle-exclamation-point" lead />
            {failed}
          </p>
        ) : null}
        <Button kind="main" saving={saving} onClick={() => void save()}>
          {saving ? t('common.saving') : t(event ? 'common.save' : 'timeline.add')}
        </Button>
      </>
    ),
    children: (
      <div className="ev-form">
        <Field
          id={id + '-title'}
          label={t('timeline.title')}
          placeholder={t('timeline.titlePlaceholder')}
          maxLength={MAX_TITLE}
          problem={tried ? problems.title : null}
          value={draft.title}
          onChange={(e) => change({ title: e.currentTarget.value })}
          autoComplete="off"
          data-first=""
        />
        <DateField
          id={id + '-day'}
          label={t('timeline.date')}
          value={draft.day}
          onChange={(day) => change({ day })}
          today={today()}
          max={today()}
          problem={tried ? problems.day : null}
        />
        <div className="field ev-tags" role="group" aria-labelledby={id + '-tags'}>
          <span className="field-label" id={id + '-tags'}>
            {t('timeline.tags')}
          </span>
          <TagWords tags={draft.tags} />
          <Button icon="tag" aria-haspopup={wide ? 'dialog' : undefined} onClick={tags.open}>
            {t('timeline.chooseTags')}
          </Button>
        </div>
        <div className="field">
          <label htmlFor={id + '-text'}>{t('timeline.what')}</label>
          <textarea
            id={id + '-text'}
            maxLength={MAX_TEXT}
            placeholder={t('timeline.whatPlaceholder')}
            value={draft.text}
            onChange={(e) => change({ text: e.currentTarget.value })}
          />
        </div>
      </div>
    ),
  };
  // The tags are a sheet over the panel, and the next page of the form where it is a sheet already.
  const page = tags.shown;
  if (!wide) return visible ? <Sheet {...shown} {...page} message={page ? <NoticeBar inSheet /> : undefined} /> : null;
  return (
    <>
      <SidePanel {...shown} />
      {page && visible ? (
        <Sheet
          {...page}
          onBack={page.page > 1 ? page.onBack : undefined}
          onClose={() => void tags.leave()}
          closesOutside={page.page === 1}
          message={<NoticeBar inSheet />}
        />
      ) : null}
    </>
  );
}

interface Shown {
  title: string;
  onClose: () => void;
  foot: ReactNode;
  children: ReactNode;
}

/** Beside the page and not over it: nothing behind it is off. Escape inside it closes it, as a sheet's. */
function SidePanel({ title, onClose, foot, children }: Shown) {
  const heading = useId();
  const panel = useRef<HTMLElement>(null);
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    const node = panel.current;
    node?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
    return () => {
      // The focus goes back to what opened it, unless something else has it already.
      const now = document.activeElement;
      const lost = !now || now === document.body || node?.contains(now);
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);
  return (
    <section
      ref={panel}
      className="ev-panel surface"
      role="dialog"
      aria-labelledby={heading}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.preventDefault();
        onClose();
      }}
    >
      <SheetHead id={heading} title={title} onClose={onClose} />
      <div className="sheet-body">{children}</div>
      <div className="sheet-foot">{foot}</div>
    </section>
  );
}
