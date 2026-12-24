// The top of the page: the app's mark and name, and the bar with the sections once there is a log to go around in. On
// a phone the bar is at the bottom, and the screens' own titles take the place of the name. `note` is what the open
// section says beside the bar.
import type { ReactNode } from 'react';
import { t } from '../i18n';
import { BrandLogo } from './BrandLogo';

export function Header({ children, note }: { children?: ReactNode; note?: ReactNode }) {
  return (
    <header className={'topbar' + (children ? ' with-tabs' : '')}>
      <div className="topbar-in">
        <div className="brand">
          <BrandLogo />
          <span>{t('app.title')}</span>
        </div>
        {children}
        {note ? <div className="topbar-note">{note}</div> : null}
      </div>
    </header>
  );
}
