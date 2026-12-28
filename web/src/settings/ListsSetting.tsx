// "Lists" in Settings (step 5.9c): each list with its metrics in words. The order changes by dragging a handle, or with Move
// up and Move down in the "⋯", where Edit and Delete (at once, with Undo in the message) are too. A list is made and
// changed in a sheet, ListSheet.tsx. Nothing here changes a metric.
import { useDragOrder } from '../components/useDragOrder';
import { DEFS, listsOf } from '../data';
import type { Moves } from '../editor/choices';
import { openList } from '../editor/open';
import { t } from '../i18n';
import type { HandleProps } from '../components/useDragOrder';
import { Button } from '../parts/Button';
import { Menu } from '../parts/Menu';
import { Empty } from '../parts/surfaces';
import type { ListDef } from '../repository/lists';
import { useStore } from '../useStore';
import { allOf } from '../util';
import { focusRow } from './focusRow';
import { deleteListNow } from './lists';
import { dropList, moveListBy } from './moves';
import { Row } from './Row';
import { sayFailed, useMoves } from './useMoves';

export const NewList = () => (
  <Button kind="main" icon="plus" disabled={!DEFS} onClick={() => openList(null)}>
    {t('settings.lists.new')}
  </Button>
);

export function ListsSetting() {
  useStore();
  const lists = listsOf();
  const { movesOf, said } = useMoves(moveListBy);
  const drag = useDragOrder('list', (id, drop) => {
    dropList(id, drop.before).catch(sayFailed);
  });
  if (!lists.length)
    return (
      <Empty icon="list" actions={<NewList />}>
        {t('settings.lists.none')}
      </Empty>
    );
  return (
    <>
      <ul className="surface set-rows" id="setting-lists">
        {lists.map((l, i) => (
          <ListRow
            key={l.list.id}
            def={l}
            handle={drag(l.list.id)}
            moves={movesOf({
              row: 'set-list-' + l.list.id,
              id: l.list.id,
              name: l.list.name,
              place: i,
              count: lists.length,
            })}
          />
        ))}
      </ul>
      {said}
      <p className="hint">{t('settings.lists.help')}</p>
    </>
  );
}

function ListRow({ def, handle, moves }: { def: ListDef; handle: HandleProps; moves: Moves }) {
  const { id, name } = def.list;
  const row = 'set-list-' + id;
  const names = def.metrics.flatMap((m) => DEFS?.metrics.find((d) => d.metric.id === m)?.metric.name ?? []);
  const line = names.length ? allOf(names) : t('settings.lists.count', { count: 0 });
  return (
    <Row
      id={row}
      handle={handle}
      name={name}
      line={line}
      own={names.length > 0}
      data-drag-row="list"
      data-id={id}
      data-group="all"
    >
      <Menu
        label={t('settings.lists.menu', { name })}
        title={{ name, own: true, line: t('settings.lists.count', { count: names.length }) }}
        items={() => [
          { icon: 'square-pen', text: t('common.edit'), onPick: () => openList(id) },
          ...(moves.up ? [{ icon: 'arrow-up', text: t('menu.up'), onPick: moves.up } as const] : []),
          ...(moves.down ? [{ icon: 'arrow-down', text: t('menu.down'), onPick: moves.down } as const] : []),
          {
            icon: 'trash',
            text: t('common.delete'),
            danger: true,
            onPick: () => void deleteListNow(def, () => focusRow(row)),
          },
        ]}
      />
    </Row>
  );
}
