// What the page shows instead of itself when its database was made for another schema version and holds the user's own
// data (session 2 of the Redesign): that nothing was changed, a copy of everything to keep, the demo (in memory, so the
// data stays as it is) and "Start from zero", which asks twice. What each one does is main.tsx's, passed in.
import { useState } from 'react';
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { QuestionSheet } from '../parts/QuestionSheet';
import { Header } from './Header';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface OtherVersionProps {
  /** Made by a later version of the app, not an earlier one. */
  newer: boolean;
  /** Save a copy of everything; the file's name. */
  copy: () => Promise<string>;
  seeDemo: () => Promise<void>;
  /** Empty the database and open the page again. */
  startAgain: () => Promise<void>;
}

/** "Save a copy", offered on the page and again in the last question: the file once there is one, or why there isn't. */
function useCopy(copy: () => Promise<string>) {
  const [saved, setSaved] = useState<string | null>(null);
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setFailed('');
    try {
      setSaved(await copy());
    } catch (e) {
      setFailed(t('otherVersion.copyFailed', { message: messageOf(e) }));
    }
    setBusy(false);
  }
  return { saved, failed, busy, save };
}

type Copying = ReturnType<typeof useCopy>;

function CopyBox({ text, said, copying }: { text: string; said: string; copying: Copying }) {
  return (
    <div className="copybox">
      <p>{text}</p>
      <Button saving={copying.busy} onClick={() => void copying.save()}>
        {t('otherVersion.copy')}
      </Button>
      <p className="copysaid" role="status">
        {said}
      </p>
    </div>
  );
}

export function OtherVersion({ newer, copy, seeDemo, startAgain }: OtherVersionProps) {
  const copying = useCopy(copy);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');

  return (
    <>
      <Header />
      <main className="wrap">
        <section className="surface asking otherversion" aria-labelledby="other-version">
          <div className="ed-body">
            <h2 id="other-version">{t(newer ? 'otherVersion.newer' : 'otherVersion.older')}</h2>
            <p>{t(newer ? 'otherVersion.newerText' : 'otherVersion.olderText')}</p>
            <CopyBox
              text={t('otherVersion.copyHint')}
              said={copying.failed || (copying.saved ? t('otherVersion.copied', { file: copying.saved }) : '')}
              copying={copying}
            />
            {problem ? <p role="alert">{problem}</p> : null}
          </div>
          <div className="ed-foot">
            <Button onClick={() => void seeDemo().catch((e: unknown) => setProblem(messageOf(e)))}>
              {t('otherVersion.demo')}
            </Button>
            <Button kind="main" onClick={() => setAsking(true)}>
              {t('otherVersion.start')}
            </Button>
            <p className="hint">{t('otherVersion.demoHint')}</p>
          </div>
        </section>
      </main>
      {asking ? <StartAgain copying={copying} startAgain={startAgain} onClose={() => setAsking(false)} /> : null}
    </>
  );
}

/** The two questions before everything goes: what is deleted, then that no copy is left but one the user saved. */
function StartAgain({
  copying,
  startAgain,
  onClose,
}: {
  copying: Copying;
  startAgain: () => Promise<void>;
  onClose: () => void;
}) {
  const [second, setSecond] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function start() {
    setBusy(true);
    try {
      await startAgain();
    } catch (e) {
      setProblem(t('otherVersion.failed', { message: messageOf(e) }));
      setBusy(false);
    }
  }

  if (!second)
    return (
      <QuestionSheet
        key="first"
        title={t('otherVersion.first')}
        onSafe={onClose}
        action={
          <Button kind="main" onClick={() => setSecond(true)}>
            {t('otherVersion.continue')}
          </Button>
        }
      >
        <p>{t('otherVersion.firstText')}</p>
      </QuestionSheet>
    );
  // A sheet of its own, with the focus on its safe button: a press meant for the first one never answers it.
  return (
    <QuestionSheet
      key="second"
      title={t('otherVersion.second')}
      onSafe={onClose}
      busy={busy}
      action={
        <Button kind="danger" saving={busy} onClick={() => void start()}>
          {t('otherVersion.confirm')}
        </Button>
      }
    >
      <p role="status">
        {copying.saved ? t('otherVersion.secondSaved', { file: copying.saved }) : t('otherVersion.secondUnsaved')}
      </p>
      <CopyBox
        text={t(copying.saved ? 'otherVersion.copyAgain' : 'otherVersion.copyNow')}
        said={copying.failed}
        copying={copying}
      />
      {problem ? <p role="alert">{problem}</p> : null}
    </QuestionSheet>
  );
}
