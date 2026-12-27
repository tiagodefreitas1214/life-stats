// The step Name: one field that searches the templates, by their words in either language, and names a metric of the
// user's own (the foot's button makes it). A template is a card pressed whole: it fills every step and opens the last
// one. What is already the user's with that word comes first, so a second one isn't made by mistake, and so does a
// template already used: the press opens it, or brings back one archived or deleted, with its values.
import type { CSSProperties, ReactNode } from 'react';
import { colorVar, type ColorName } from '../colors';
import { categoryColor, DEFS, isArchived, metricVars } from '../data';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';
import type { MetricDef } from '../metrics/defs';
import { MAX_NAME } from '../metrics/validate';
import { groupCategory, templateMatches, yoursFrom } from '../templates/choose';
import { TEMPLATE_GROUPS, type Template, type TemplateGroup } from '../templates/templates';
import { fmt } from '../util';
import { FieldProblems, TextBox } from './fields';
import type { ScreenProps } from './screen';

/** The metrics whose name holds what was typed, case and spaces aside. */
export function matchesOf(text: string, metrics: readonly MetricDef[]): MetricDef[] {
  const word = text.trim().toLowerCase();
  if (!word) return [];
  return metrics.filter((d) => d.metric.name.toLowerCase().includes(word)).slice(0, 5);
}

/** What a template asks for, in a word or two: "Hours", "Yes or no", "1 to 10". */
export function templateLine(tpl: Template): string {
  const a = tpl.answer;
  if (a.type === 'number') return t('templates.' + tpl.key + '.counts');
  if (a.type === 'scale') return t('editor.name.range', { min: fmt(a.min ?? 0), max: fmt(a.max ?? 0) });
  return t('editor.answer.' + a.type);
}

/** What the press on a metric already the user's does: "Archived: use it again"; and, in use, what is given. */
const yoursLine = (d: MetricDef, inUse: string) =>
  d.metric.deleted_at !== null ? t('editor.name.deleted') : isArchived(d) ? t('editor.name.archived') : inUse;

/** The colour of a group's icons while the user has no category of it. */
const GROUP_COLORS: Record<TemplateGroup, ColorName> = {
  body: 'blue',
  mind: 'violet',
  habits: 'green',
  cutDown: 'orange',
};
const groupVars = (group: TemplateGroup) => {
  const { id, made } = groupCategory(group, DEFS?.categories ?? []);
  return { '--cat': made ? colorVar(GROUP_COLORS[group]) : categoryColor(id) } as CSSProperties;
};

/** One thing to press, whole: its icon, its name and what it is. */
function Card(p: { icon: string | null; style?: CSSProperties; name: ReactNode; line: string; onClick: () => void }) {
  return (
    <button type="button" className="cr-card" style={p.style} onClick={p.onClick}>
      <Icon name={p.icon} />
      <span className="cr-card-words">
        <b>{p.name}</b> <span>{p.line}</span>
      </span>
    </button>
  );
}

const Yours = ({ def, inUse, onOpen }: { def: MetricDef; inUse: string; onOpen: (def: MetricDef) => void }) => (
  <Card
    icon={def.metric.icon}
    style={metricVars(def)}
    name={<span data-user-text>{def.metric.name}</span>}
    line={yoursLine(def, inUse)}
    onClick={() => onOpen(def)}
  />
);

interface NameProps extends ScreenProps {
  onOpen: (def: MetricDef) => void;
  onTemplate?: (tpl: Template) => void;
  /** The metric being edited: its own name isn't offered. */
  self?: string;
}

export function NameScreen({ form, change, problems, onNext, onOpen, onTemplate, self }: NameProps) {
  const all = [...(DEFS?.metrics ?? []), ...(DEFS?.deleted ?? []).map((d) => d.def)];
  const creating = !form.base && onTemplate;
  const templates = creating ? templateMatches(form.name) : [];
  const fromTemplates = new Set(templates.map((tpl) => yoursFrom(tpl, all)?.metric.id));
  const matches = matchesOf(
    form.name,
    all.filter((d) => d.metric.id !== self && !fromTemplates.has(d.metric.id)),
  );
  return (
    <>
      <div className="cr-search">
        <div className="cr-searchbox">
          <UiIcon name="search" />
          <TextBox
            field="name"
            label={t('editor.name.label')}
            value={form.name}
            onChange={(name) => change({ name })}
            problems={problems}
            maxLength={MAX_NAME}
            placeholder={creating ? t('editor.name.placeholder') : undefined}
            userText
            autoFocus
            onEnter={onNext}
          />
        </div>
        <FieldProblems field="name" problems={problems} />
      </div>
      {matches.length ? (
        <div className="cr-group" role="group" aria-labelledby="cr-yours">
          <h3 id="cr-yours">{t('editor.name.yoursHead')}</h3>
          <div className="cr-cards">
            {matches.map((d) => (
              <Yours key={d.metric.id} def={d} inUse={t('editor.name.open')} onOpen={onOpen} />
            ))}
          </div>
        </div>
      ) : null}
      {creating && !templates.length ? <p className="hint">{t('editor.name.noTemplate')}</p> : null}
      {TEMPLATE_GROUPS.map((group) => {
        const shown = templates.filter((tpl) => tpl.group === group);
        if (!creating || !shown.length) return null;
        return (
          <div key={group} className="cr-group" role="group" aria-labelledby={'cr-group-' + group}>
            <h3 id={'cr-group-' + group}>{t('templates.group.' + group)}</h3>
            <div className="cr-cards" style={groupVars(group)}>
              {shown.map((tpl) => {
                const yours = yoursFrom(tpl, all);
                return yours ? (
                  <Yours key={tpl.key} def={yours} inUse={t('editor.name.yours')} onOpen={onOpen} />
                ) : (
                  <Card
                    key={tpl.key}
                    icon={tpl.icon}
                    name={t('templates.' + tpl.key + '.name')}
                    line={templateLine(tpl)}
                    onClick={() => onTemplate(tpl)}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}
