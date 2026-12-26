// A metric chosen from a list with their icons, as the main chart, the parts under the cards and the creator's "Comes
// after" choose theirs.
import { activeGroups, groupedDefs, isArchived, metricVars } from '../data';
import { CatDot } from '../components/CatDot';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import type { MetricDef } from '../metrics/defs';
import { Option, Select } from '../parts/Select';

interface Props {
  id: string;
  /** What is being chosen, read out: "Metric". */
  label: string;
  /** The metric chosen, or null while there is none, which `empty` says. */
  def: MetricDef | null;
  onChange: (key: string) => void;
  /** The words of having none, where that can be chosen. */
  empty?: string;
}

export function MetricPick({ id, label, def, onChange, empty }: Props) {
  const archived = groupedDefs().flatMap((g) => g.metrics.filter(isArchived));
  return (
    <Select
      id={id}
      label={label}
      value={def?.metric.id ?? ''}
      onChange={onChange}
      mark={def ? <Icon name={def.metric.icon} /> : null}
      style={def ? metricVars(def) : undefined}
      quiet={!def}
    >
      {empty ? <Option value="" text={empty} /> : null}
      {activeGroups().map((g) => (
        <MetricGroup key={g.cat.key} label={g.cat.label} metrics={g.metrics} />
      ))}
      {archived.length ? <MetricGroup label={t('lifecycle.archivedGroup')} metrics={archived} /> : null}
    </Select>
  );
}

/** The metrics of a category in a list, each with its icon in its colour, or its category's dot. */
export function MetricGroup({ label, metrics }: { label: string; metrics: readonly MetricDef[] }) {
  return (
    <optgroup label={label}>
      {metrics.map((def) => (
        <Option
          key={def.metric.id}
          value={def.metric.id}
          text={def.metric.name}
          mark={def.metric.icon ? <Icon name={def.metric.icon} /> : <CatDot />}
          style={metricVars(def)}
          userText
        />
      ))}
    </optgroup>
  );
}
