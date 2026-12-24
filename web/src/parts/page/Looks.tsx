// Each look as a block of its own: the two attributes that <html> has in the app, on a section, restyle just that one.
import { SETTING_OPTIONS } from '../../settings/options';
import { t } from '../../i18n';
import { Parts } from './Parts';

const MODES = ['light', 'dark'] as const;

export function Looks({ search }: { search: string }) {
  const asked = new URLSearchParams(search);
  const looks = SETTING_OPTIONS.palette!.flatMap((palette) => MODES.map((mode) => ({ palette, mode }))).filter(
    (l) => (asked.get('palette') ?? l.palette) === l.palette && (asked.get('mode') ?? l.mode) === l.mode,
  );
  return (
    <>
      {looks.map(({ palette, mode }) => (
        <section
          key={palette + mode}
          className="look"
          data-palette={palette}
          data-mode={mode}
          aria-label={`${t('settings.palette.' + palette)}, ${mode}`}
        >
          <h1>
            {t('settings.palette.' + palette)}, {mode}
          </h1>
          <Parts />
        </section>
      ))}
    </>
  );
}
