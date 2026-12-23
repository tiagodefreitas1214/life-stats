// Screen 1: what do you want to track? One word, then, for a new metric, the templates that match it (step 5.13a:
// all four groups with nothing typed, each found by its words in either language; the foot's button creates one of
// the user's own with the word), and the metrics
// already yours with that word in their name, to open in the editor instead of making a second one (editing, the
// metric's own name is left out): one archived or deleted is offered back, restored, with its values. A template the
// user already has (by its key) is offered the same way. Choosing a template fills every screen and opens screen 4.
import { DEFS, isArchived } from '../data';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import type { MetricDef } from '../metrics/defs';
import { MAX_NAME } from '../metrics/validate';
import { templateMatches, yoursFrom } from '../templates/choose';
import { TEMPLATE_GROUPS, type Template } from '../templates/templates';
import { fmt } from '../util';
import { Field, TextBox } from './fields';
import type { ScreenProps } from './screen';

/** The metrics whose name holds what was typed, case and spaces aside. */
export function matchesOf(text: string, metrics: readonly MetricDef[]): MetricDef[] {
  const word = text.trim().toLowerCase();
  if (!word) return [];
  return metrics.filter((d) => d.metric.name.toLowerCase().includes(word)).slice(0, 5);
}

/** How a template is answered, in a few words: "Amount · h", "Rating · 1–5", "Amount · cups · +1". */
export function templateLine(tpl: Template): string {
  const a = tpl.answer;
  const parts = [t('editor.answer.' + a.type)];
  if (a.type === 'scale' && typeof a.min === 'number' && typeof a.max === 'number')
    parts.push(fmt(a.min) + '–' + fmt(a.max));
  if (tpl.unit) parts.push(t('templates.' + tpl.key + '.unit'));
  if (a.input === 'increment') parts.push(t('editor.name.plusOne'));
  return parts.join(' · ');
}

/** "archived" or "deleted" for a metric out of use, else null. */
const goneOf = (d: MetricDef) => (d.metric.deleted_at !== null ? 'deleted' : isArchived(d) ? 'archived' : null);

/** Open, or Restore for one archived or deleted: the metric of the user's that a word or a template found. */
function OpenButton({ def, onOpen }: { def: MetricDef; onOpen: (def: MetricDef) => void }) {
  const gone = goneOf(def);
  const name = def.metric.name;
  return (
    <button
      className="textbtn"
      type="button"
      aria-label={gone ? t('lifecycle.restoreLabel', { name }) : t('editor.name.openOne', { name })}
      onClick={() => onOpen(def)}
    >
      {gone ? t('lifecycle.restore') : t('editor.name.open')}
    </button>
  );
}

export function NameScreen({
  form,
  change,
  problems,
  onNext,
  onOpen,
  onTemplate,
  self,
}: ScreenProps & { onOpen: (def: MetricDef) => void; onTemplate?: (tpl: Template) => void; self?: string }) {
  const all = [...(DEFS?.metrics ?? []), ...(DEFS?.deleted ?? []).map((d) => d.def)];
  const creating = !form.base && onTemplate;
  const templates = creating ? templateMatches(form.name) : [];
  const fromTemplates = new Set(
    templates.flatMap((tpl) => {
      const d = yoursFrom(tpl, all);
      return d ? [d.metric.id] : [];
    }),
  );
  const matches = matchesOf(
    form.name,
    all.filter((d) => d.metric.id !== self && !fromTemplates.has(d.metric.id)),
  );
  return (
    <>
      <Field field="name" label={t('editor.name.label')} problems={problems}>
        <TextBox
          field="name"
          value={form.name}
          onChange={(name) => change({ name })}
          problems={problems}
          maxLength={MAX_NAME}
          placeholder={t('editor.name.placeholder')}
          userText
          autoFocus
          onEnter={onNext}
        />
      </Field>
      {creating ? (
        <section className="ed-matches ed-templates" aria-labelledby="ed-templates-head">
          <h3 className="eyebrow" id="ed-templates-head">
            {t('editor.name.templates')}
          </h3>
          {templates.length ? null : <p className="hint">{t('editor.name.noTemplate')}</p>}
          {TEMPLATE_GROUPS.map((group) => {
            const shown = templates.filter((tpl) => tpl.group === group);
            if (!shown.length) return null;
            return (
              <div key={group} role="group" aria-labelledby={'ed-tgroup-' + group}>
                <div className="hint" id={'ed-tgroup-' + group}>
                  {t('templates.group.' + group)}
                </div>
                <ul>
                  {shown.map((tpl) => {
                    const name = t('templates.' + tpl.key + '.name');
                    const yours = yoursFrom(tpl, all);
                    const gone = yours ? goneOf(yours) : null;
                    return (
                      <li key={tpl.key}>
                        <span>
                          <Icon name={tpl.icon} />
                          <span>{name}</span> <span className="hint">· {templateLine(tpl)}</span>
                          {yours ? (
                            <span className="statemark">
                              {gone ? t('lifecycle.' + gone) : t('editor.name.already')}
                            </span>
                          ) : null}
                        </span>
                        {yours ? (
                          <OpenButton def={yours} onOpen={onOpen} />
                        ) : (
                          <button
                            className="textbtn"
                            type="button"
                            aria-label={t('editor.name.chooseOne', { name })}
                            onClick={() => onTemplate(tpl)}
                          >
                            {t('editor.name.choose')}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
      ) : null}
      {matches.length ? (
        <div className="ed-matches">
          <div className="eyebrow">{t('editor.name.yours')}</div>
          <ul>
            {matches.map((d) => {
              const gone = goneOf(d);
              return (
                <li key={d.metric.id}>
                  <span>
                    <span data-user-text>{d.metric.name}</span>
                    {gone ? <span className="statemark">{t('lifecycle.' + gone)}</span> : null}
                  </span>
                  <OpenButton def={d} onOpen={onOpen} />
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </>
  );
}
