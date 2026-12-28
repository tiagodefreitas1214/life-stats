// The Settings tab: a short first page, with how the app looks and reads in view, then a line for everything else, each
// opening a screen of its own (screens.ts). What a line holds now is said by held.ts.
import { useLayoutEffect, useRef, useState } from 'react';
import { hasDataFiles } from '../backup/files';
import { StatusLine, said } from '../components/StatusLine';
import { usePhone } from '../components/useWide';
import { listsOf } from '../data';
import { t } from '../i18n';
import type { UiIconName } from '../icons/interface';
import { useSlide } from '../motion';
import { IconButton } from '../parts/Button';
import { OpenRow, OpenRows } from '../parts/OpenRow';
import { useStore } from '../useStore';
import { ArchivedMetrics } from './Archived';
import { chooseSetting } from './choose';
import { DeletedMetrics } from './DeletedMetrics';
import { archivedText, deletedText, goneText, listsText, metricsText, pausedText } from './held';
import { ListsSetting, NewList } from './ListsSetting';
import { Metrics } from './Metrics';
import { ALL_SETTINGS } from './options';
import { Paused } from './Paused';
import { Palettes, SettingLine } from './SettingLine';
import { closeScreen, firstPageAt, openScreen, useScreen, type Screen } from './screens';
import { ExportScreen, ImportScreen } from './YourData';

const isData = (screen: Screen | null) => screen === 'export' || screen === 'import';

export function SettingsView({ open }: { open: boolean }) {
  useStore();
  const phone = usePhone();
  const asked = useScreen();
  // The demo kept in memory has no files to export or import.
  const screen = isData(asked) && !hasDataFiles() ? null : asked;
  const title = useRef<HTMLHeadingElement>(null);
  const page = useRef<HTMLDivElement>(null);
  useSlide(page, screen ? 1 : 0);
  const was = useRef(screen);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = screen;
    if (from === screen || !open) return;
    window.scrollTo(0, screen ? 0 : firstPageAt());
    if (screen) title.current?.focus({ preventScroll: true });
    else if (from) lineOf(from)?.focus({ preventScroll: true });
  }, [screen, open]);

  // On a phone the archived and the deleted ones share a line and a screen, each under its name there.
  const both = phone && (screen === 'archived' || screen === 'deleted');
  return (
    <div className="settings" ref={page}>
      {screen ? (
        <div className="set-head">
          <IconButton icon="arrow-left" label={t('settings.back')} onClick={closeScreen} />
          <h2 ref={title} tabIndex={-1}>
            {t('settings.home.' + (both ? 'gone' : screen))}
          </h2>
          {screen === 'lists' && listsOf().length ? <NewList /> : null}
        </div>
      ) : (
        <FirstPage phone={phone} />
      )}
      {screen === 'metrics' ? (
        <div className="set-screen">
          <Metrics />
        </div>
      ) : null}
      {screen === 'lists' ? (
        <div className="set-screen">
          <ListsSetting />
        </div>
      ) : null}
      {screen === 'paused' ? (
        <div className="set-screen">
          <Paused />
        </div>
      ) : null}
      {both || screen === 'archived' ? (
        <section className="set-screen" aria-label={both ? t('settings.home.archived') : undefined}>
          {both ? <h3 className="set-group">{t('settings.home.archived')}</h3> : null}
          <ArchivedMetrics />
        </section>
      ) : null}
      {both || screen === 'deleted' ? (
        <section className="set-screen" aria-label={both ? t('settings.home.deleted') : undefined}>
          {both ? <h3 className="set-group">{t('settings.home.deleted')}</h3> : null}
          <DeletedMetrics />
        </section>
      ) : null}
      {screen === 'export' ? (
        <div className="set-screen">
          <ExportScreen />
        </div>
      ) : null}
      {screen === 'import' ? (
        <div className="set-screen">
          <ImportScreen />
        </div>
      ) : null}
    </div>
  );
}

const LINES = 'data-screen';
/** The line that opens a screen, or the one it shares on a phone. */
const lineOf = (screen: Screen) =>
  document.querySelector<HTMLElement>(`[${LINES}="${screen}"]`) ??
  (screen === 'deleted' ? document.querySelector<HTMLElement>(`[${LINES}="archived"]`) : null);

function FirstPage({ phone }: { phone: boolean }) {
  const [status, setStatus] = useState(said(''));
  const line = (screen: Screen, icon: UiIconName, holds: string, name: string = screen) => (
    <OpenRow
      key={screen}
      icon={icon}
      name={t('settings.home.' + name)}
      data-screen={screen}
      onClick={() => openScreen(screen)}
    >
      <span>{holds}</span>
    </OpenRow>
  );
  const lists = listsText();
  return (
    <>
      <div className="viewhead">
        <h2>{t('settings.heading')}</h2>
        <StatusLine id="settings-status" outcome={status} />
      </div>
      <div className="set-first">
        <section aria-labelledby="set-look">
          <h3 className="set-group" id="set-look">
            {t('settings.home.look')}
          </h3>
          <div className="surface set-look">
            {ALL_SETTINGS.map((item) => {
              const Setting = item.kind === 'palette' ? Palettes : SettingLine;
              return (
                <Setting key={item.key} item={item} onChoose={(value) => void chooseSetting(item, value, setStatus)} />
              );
            })}
          </div>
        </section>
        <section aria-labelledby="set-yours">
          <h3 className="set-group" id="set-yours">
            {t('settings.home.yours')}
          </h3>
          <OpenRows>
            {line('metrics', 'layout-list', metricsText())}
            <OpenRow
              icon="list"
              name={t('settings.home.lists')}
              data-screen="lists"
              onClick={() => openScreen('lists')}
            >
              <span className="set-names">
                {lists.count}
                {lists.names ? <span data-user-text>{lists.names}</span> : null}
              </span>
            </OpenRow>
            {line('paused', 'circle-pause', pausedText())}
            {phone
              ? line('archived', 'archive', goneText(), 'gone')
              : [line('archived', 'archive', archivedText()), line('deleted', 'trash', deletedText())]}
          </OpenRows>
        </section>
        <section aria-labelledby="set-data">
          <h3 className="set-group" id="set-data">
            {t('backup.group')}
          </h3>
          {hasDataFiles() ? (
            <OpenRows>
              {line('export', 'download', t('settings.home.exportLine'))}
              {line('import', 'upload', t('settings.home.importLine'))}
            </OpenRows>
          ) : null}
          <p className="hint">{t('settings.home.device')}</p>
        </section>
      </div>
    </>
  );
}
