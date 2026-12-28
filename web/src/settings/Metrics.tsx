// "Metrics and categories" in Settings: a search, "New metric" and "New category", then a card per category in use, in its
// order ("Other" where it was put, empty ones too), with a line per metric: its goal in words. The order changes by
// dragging a handle, with the mouse or a finger (step 5.9d: a metric dropped in another category moves there, which is
// History), or with Move up and Move down in the "⋯", which has everything else too (editor/choices.ts).
import { useState } from 'react';
import { CatDot } from '../components/CatDot';
import { useDragOrder, type HandleProps } from '../components/useDragOrder';
import { activeGroups, categoryList, catVars, DEFS, isOther, metricVars, today, type CategoryWithSlot } from '../data';
import { categoryChoices, metricChoices, type Moves } from '../editor/choices';
import { openCategory, openCreator } from '../editor/open';
import { goalLine } from '../editor/preview';
import { t } from '../i18n';
import { searchable } from '../icons/icons';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';
import type { MetricDef } from '../metrics/defs';
import { Button } from '../parts/Button';
import { Menu } from '../parts/Menu';
import { useStore } from '../useStore';
import { focusRow } from './focusRow';
import { dropCategory, dropMetric, moveCategoryBy, moveMetricBy } from './moves';
import { CardHead, namedBy, Row } from './Row';
import { sayFailed, useMoves } from './useMoves';

interface Group {
  cat: CategoryWithSlot;
  metrics: readonly MetricDef[];
}

/** Every live category, and a group the definitions hold no row for (a test's "Other"), each with its metrics in use. */
function groupsOf(): Group[] {
  const active = DEFS ? activeGroups() : [];
  const listed = DEFS ? categoryList() : [];
  const cats = [...listed, ...active.map((g) => g.cat).filter((c) => !listed.includes(c))];
  return cats.map((cat) => ({ cat, metrics: active.find((g) => g.cat === cat)?.metrics ?? [] }));
}

/** What a search finds: the metrics with every word of it in their name, and whole the categories with them in theirs. */
function found(groups: readonly Group[], typed: string): readonly Group[] {
  const words = searchable(typed).split(' ').filter(Boolean);
  const has = (name: string) => words.every((w) => searchable(name).includes(w));
  return groups.flatMap((g) => {
    if (has(g.cat.label)) return [g];
    const metrics = g.metrics.filter((d) => has(d.metric.name));
    return metrics.length ? [{ ...g, metrics }] : [];
  });
}

export function Metrics() {
  useStore();
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const groups = groupsOf();
  const shown = searching ? found(groups, query) : groups;
  const metricMoves = useMoves(moveMetricBy);
  const categoryMoves = useMoves(moveCategoryBy);
  const dragMetric = useDragOrder('metric', (id, drop) => dropMetric(id, drop.before, drop.group).catch(sayFailed));
  const dragCategory = useDragOrder('category', (id, drop) => dropCategory(id, drop.before).catch(sayFailed));
  /** With a search some rows are out of view: nothing is put in order among the ones that are left. */
  const ordered = (cat: CategoryWithSlot) => !searching && !!cat.id;
  return (
    <>
      <div className="set-tools">
        <div className="field set-search">
          <UiIcon name="search" />
          <input
            type="search"
            value={query}
            placeholder={t('settings.metrics.search')}
            aria-label={t('settings.metrics.searchLabel')}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </div>
        <Button kind="main" icon="plus" disabled={!DEFS} onClick={() => void openCreator()}>
          {t('editor.newMetric')}
        </Button>
        <Button icon="plus" disabled={!DEFS} onClick={() => openCategory(null)}>
          {t('settings.categories.new')}
        </Button>
      </div>
      <div className="set-cats" id="setting-metrics">
        {shown.map((g) => {
          const place = groups.findIndex((x) => x.cat === g.cat);
          const row = 'set-cat-' + g.cat.key;
          const moves = ordered(g.cat)
            ? categoryMoves.movesOf({ row, id: g.cat.id!, name: g.cat.label, place, count: groups.length })
            : {};
          return (
            <CategoryCard
              key={g.cat.key}
              {...g}
              moves={moves}
              handle={ordered(g.cat) ? dragCategory(g.cat.id!) : undefined}
              rowOf={(d, i) =>
                ordered(g.cat)
                  ? {
                      handle: dragMetric(d.metric.id),
                      moves: metricMoves.movesOf({
                        row: 'set-metric-' + d.metric.id,
                        id: d.metric.id,
                        name: d.metric.name,
                        place: i,
                        count: g.metrics.length,
                      }),
                    }
                  : {}
              }
            />
          );
        })}
      </div>
      {searching && !shown.length ? (
        <div className="set-notfound">
          <p>{t('settings.metrics.notFound')}</p>
          <Button onClick={() => setQuery('')}>{t('settings.metrics.clearSearch')}</Button>
        </div>
      ) : null}
      {categoryMoves.said}
      {metricMoves.said}
      {searching ? null : <p className="hint">{t('settings.metrics.help')}</p>}
    </>
  );
}

interface Order {
  handle?: HandleProps;
  moves?: Moves;
}

interface CategoryCardProps extends Group, Order {
  rowOf: (def: MetricDef, index: number) => Order;
}

function CategoryCard({ cat, metrics, handle, moves, rowOf }: CategoryCardProps) {
  const head = 'set-cat-' + cat.key;
  const row = DEFS?.categories.find((c) => c.id === cat.id);
  const other = !row || isOther(row);
  return (
    <section
      className="surface set-rows set-cat"
      data-moves={'card-' + head}
      style={catVars(cat)}
      {...namedBy(head)}
      {...(cat.id
        ? { 'data-drag-row': 'category', 'data-drag-group': 'metric', 'data-id': cat.id, 'data-group': 'all' }
        : {})}
    >
      <CardHead id={head} mark={<CatDot />} handle={handle} name={cat.label} own={cat.own} count={metrics.length}>
        <Menu
          label={t('log.categoryMenu', { name: cat.label })}
          title={{
            mark: <CatDot />,
            name: cat.label,
            own: cat.own,
            line: t('menu.category', { count: metrics.length }),
          }}
          items={() => categoryChoices(cat, () => focusRow(head), moves)}
        />
      </CardHead>
      {metrics.length ? (
        <ul>
          {metrics.map((d, i) => (
            <MetricRow key={d.metric.id} def={d} category={cat.id} {...rowOf(d, i)} />
          ))}
        </ul>
      ) : (
        <p className="hint">{t(other ? 'settings.categories.otherHint' : 'settings.categories.empty')}</p>
      )}
    </section>
  );
}

interface MetricRowProps extends Order {
  def: MetricDef;
  category: string | null;
}

function MetricRow({ def, category, handle, moves }: MetricRowProps) {
  const { id, name, icon } = def.metric;
  const row = 'set-metric-' + id;
  const goal = goalLine(def, today());
  return (
    <Row
      id={row}
      style={metricVars(def)}
      handle={handle}
      mark={<Icon name={icon} />}
      name={name}
      line={goal}
      own
      {...(handle ? { 'data-drag-row': 'metric', 'data-id': id, 'data-group': category ?? undefined } : {})}
    >
      <Menu
        label={t('log.menu', { name })}
        title={{ mark: <Icon name={icon} />, name, own: true, line: goal, about: def.metric.hint }}
        items={() => metricChoices(def, { moves }, () => focusRow(row))}
      />
    </Row>
  );
}
