// A metric chosen from a list with their icons, as the main chart and the parts under the cards choose theirs. A real
// <select>: its keys, its typing to find a name and what a screen reader says are the browser's.
import type { ReactNode } from 'react';
import { activeGroups, groupedDefs, isArchived, metricVars } from '../data';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';
import type { MetricDef } from '../metrics/defs';

interface Props {
  id: string;
  /** What is being chosen, read out: "Metric". */
  label: string;
  /** The metric chosen, or null while there is none, which `empty` says. */
  def: MetricDef | null;
  onChange: (key: string) => void;
  /** The words of having none, where that can be chosen. */
  empty?: ReactNode;
}

export function MetricPick({ id, label, def, onChange, empty }: Props) {
  return (
    <span className="pick" style={def ? metricVars(def) : undefined}>
      {def ? <Icon name={def.metric.icon} /> : null}
      <select
        id={id}
        className={def ? undefined : 'is-empty'}
        aria-label={label}
        value={def?.metric.id ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        {empty ? <option value="">{empty}</option> : null}
        <MetricOptions />
      </select>
      <UiIcon name="chevron-down" />
    </span>
  );
}

/**
 * The metrics in use by category, then the archived ones. Each has its icon where the browser can draw one in a list
 * (style.css, "base-select"); anywhere else they are the names alone.
 */
function MetricOptions() {
  const archived = groupedDefs().flatMap((g) => g.metrics.filter(isArchived));
  const option = (x: MetricDef) => (
    <option key={x.metric.id} value={x.metric.id} style={metricVars(x)} data-user-text>
      {x.metric.icon ? <Icon name={x.metric.icon} /> : <i className="catdot" />}
      {x.metric.name}
    </option>
  );
  return [
    ...activeGroups().map((g) => (
      <optgroup key={g.cat.key} label={g.cat.label}>
        {g.metrics.map(option)}
      </optgroup>
    )),
    archived.length ? (
      <optgroup key="archived" label={t('lifecycle.archivedGroup')}>
        {archived.map(option)}
      </optgroup>
    ) : null,
  ];
}
