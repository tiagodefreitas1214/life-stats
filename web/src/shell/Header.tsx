// The top of the page: the app's mark and name, and the bar with the sections once there is a log to go around in. On
// a phone the bar is at the bottom, and the screens' own titles take the place of the name.
import type { ReactNode } from 'react';
import { t } from '../i18n';
import { BrandLogo } from './BrandLogo';

export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className={'topbar' + (children ? ' with-tabs' : '')}>
      <div className="topbar-in">
        <div className="brand">
          <BrandLogo />
          <span>{t('app.title')}</span>
        </div>
        {children}
      </div>
    </header>
  );
}
