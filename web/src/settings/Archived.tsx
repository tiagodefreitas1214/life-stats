// "Archived" in Settings: a card for each archived category with its archived metrics under it, then the archived metrics of
// the others. "Use again" brings one back at once; the "⋯" has its History and Delete….
import { CatDot } from '../components/CatDot';
import { archivedCategories, categoryOfId, catVars, DEFS, isArchived, metricVars } from '../data';
import { askDelete, changeCategoryNow, changeNow } from '../editor/lifecycle';
import { openHistory } from '../editor/open';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import type { MetricDef } from '../metrics/defs';
import type { CategoryRow as CategoryRowData } from '../model/types';
import { Menu } from '../parts/Menu';
import { Empty } from '../parts/surfaces';
import { useStore } from '../useStore';
import { focusRow } from './focusRow';
import { loggedText } from './held';
import { BackButton, CardHead, namedBy, Row } from './Row';

export function ArchivedMetrics() {
  useStore();
  const archived = DEFS ? DEFS.metrics.filter(isArchived) : [];
  const shelved = archivedCategories();
  const loose = archived.filter((d) => !shelved.some((c) => c.id === d.metric.category_id));
  if (!archived.length && !shelved.length) return <Empty icon="archive">{t('settings.archived.none')}</Empty>;
  return (
    <>
      <div className="set-cats" id="setting-archived">
        {shelved.map((c) => (
          <ArchivedCategory key={c.id} row={c} metrics={archived.filter((d) => d.metric.category_id === c.id)} />
        ))}
        {loose.length ? (
          <ul className="surface set-rows">
            {loose.map((d) => (
              <ArchivedRow key={d.metric.id} def={d} />
            ))}
          </ul>
        ) : null}
      </div>
      <p className="hint">{t('lifecycle.archivedHelp')}</p>
    </>
  );
}

function ArchivedRow({ def }: { def: MetricDef }) {
  const { id, name, icon } = def.metric;
  const row = 'set-metric-' + id;
  const back = () => focusRow(row);
  const line = loggedText(def);
  return (
    <Row id={row} style={metricVars(def)} mark={<Icon name={icon} />} name={name} line={line}>
      <BackButton
        action="unarchive"
        label={t('lifecycle.unarchiveLabel', { name })}
        onClick={() => void changeNow(def, 'unarchive', { focus: true, focusAfterUndo: back })}
      />
      <Menu
        label={t('log.menu', { name })}
        title={{ mark: <Icon name={icon} />, name, own: true, line }}
        items={() => [
          { icon: 'rotate-ccw-clock', text: t('history.open'), onPick: () => void openHistory(id) },
          {
            icon: 'trash',
            text: t('menu.delete'),
            danger: true,
            onPick: () => void askDelete({ metric: id }, { focusAfterUndo: back }),
          },
        ]}
      />
    </Row>
  );
}

/** The category with the metrics archived in it: used again, exactly those that went with it come back. */
function ArchivedCategory({ row, metrics }: { row: CategoryRowData; metrics: readonly MetricDef[] }) {
  const { id, name } = row;
  const head = 'set-archcat-' + id;
  const back = () => focusRow(head);
  return (
    <section
      className="surface set-rows set-cat"
      data-moves={'card-' + head}
      style={catVars(categoryOfId(id))}
      {...namedBy(head)}
    >
      <CardHead id={head} mark={<CatDot />} name={name} own count={metrics.length}>
        <BackButton
          action="unarchive"
          label={t('lifecycle.category.unarchiveLabel', { name })}
          onClick={() => void changeCategoryNow(id, 'unarchive', { focus: true, focusAfterUndo: back })}
        />
        <Menu
          label={t('log.categoryMenu', { name })}
          title={{ mark: <CatDot />, name, own: true, line: t('menu.category', { count: metrics.length }) }}
          items={() => [
            {
              icon: 'trash',
              text: t('menu.delete'),
              danger: true,
              onPick: () => void askDelete({ category: id }, { focusAfterUndo: back }),
            },
          ]}
        />
      </CardHead>
      <ul>
        {metrics.map((d) => (
          <ArchivedRow key={d.metric.id} def={d} />
        ))}
      </ul>
    </section>
  );
}
