// What the page shows instead of itself when it can't open its database: the app's name and why.
import { t } from '../i18n';
import { BrandLogo } from './BrandLogo';

export function StartProblem({ message }: { message: string }) {
  return (
    <>
      <header className="top">
        <div className="brand">
          <BrandLogo />
          <span>{t('app.title')}</span>
        </div>
      </header>
      <div className="notice error" role="alert">
        {message}
      </div>
    </>
  );
}
