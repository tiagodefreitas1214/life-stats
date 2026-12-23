// Screen 1: what do you want to track? One word, and the metrics already yours with that word in their name, to open
// in the editor instead of making a second one (editing, the metric's own name is left out). Templates come in 5.13.
import { DEFS } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { MAX_NAME } from '../metrics/validate';
import { Field, TextBox } from './fields';
import type { ScreenProps } from './screen';

/** The metrics whose name holds what was typed, case and spaces aside. */
export function matchesOf(text: string, metrics: readonly MetricDef[]): MetricDef[] {
  const word = text.trim().toLowerCase();
  if (!word) return [];
  return metrics.filter((d) => d.metric.name.toLowerCase().includes(word)).slice(0, 5);
}

export function NameScreen({
  form,
  change,
  problems,
  onNext,
  onOpen,
  self,
}: ScreenProps & { onOpen: (def: MetricDef) => void; self?: string }) {
  const matches = matchesOf(
    form.name,
    (DEFS?.metrics ?? []).filter((d) => d.metric.id !== self),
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
      {matches.length ? (
        <div className="ed-matches">
          <div className="eyebrow">{t('editor.name.yours')}</div>
          <ul>
            {matches.map((d) => (
              <li key={d.metric.id}>
                <span data-user-text>{d.metric.name}</span>
                <button
                  className="textbtn"
                  type="button"
                  aria-label={t('editor.name.openOne', { name: d.metric.name })}
                  onClick={() => onOpen(d)}
                >
                  {t('editor.name.open')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
