// The step Name: what to achieve, one tag of the few offered or of all of them, and six ideas to start from, each a card
// pressed whole. An idea fills in how it is measured, its icon and its tag, and goes on to the next step.
import type { CSSProperties } from 'react';
import { FieldProblems, TextBox } from '../../../editor/fields';
import { t } from '../../../i18n';
import { Icon } from '../../../icons/Icon';
import { MAX_NAME } from '../../../metrics/validate';
import { tagColor } from '../../tags';
import { TagField } from './fields';
import { withIdea } from './form';
import { IDEA_KEYS, IDEAS, type IdeaKey } from './ideas';
import type { StepProps } from './step';

interface NameProps extends StepProps {
  /** Every tag, on a page of its own. */
  onAllTags: () => void;
  onIdea: () => void;
}

export function NameStep({ form, change, problems, onNext, onAllTags, onIdea }: NameProps) {
  const fromIdea = (idea: IdeaKey) => {
    change((f) => withIdea(f, idea));
    onIdea();
  };
  return (
    <>
      <div className="mk-name">
        <TextBox
          field="name"
          label={t('goalMaker.title.1')}
          value={form.name}
          onChange={(name) => change({ name })}
          problems={problems}
          maxLength={MAX_NAME}
          placeholder={t('goalMaker.nameHolder')}
          userText
          autoFocus
          onEnter={onNext}
        />
        <FieldProblems field="name" problems={problems} />
      </div>
      <TagField {...{ form, change }} onAll={onAllTags} />
      <div className="cr-group" role="group" aria-labelledby="mk-ideas">
        <h3 id="mk-ideas">{t('goalMaker.ideas')}</h3>
        <div className="cr-cards">
          {IDEA_KEYS.map((key) => {
            const { icon, kind, tag } = IDEAS[key];
            return (
              <button
                key={key}
                type="button"
                className="cr-card"
                style={{ '--cat': tagColor(tag) } as CSSProperties}
                onClick={() => fromIdea(key)}
              >
                <Icon name={icon} />
                <span className="cr-card-words">
                  <b>{t('goalMaker.idea.' + key)}</b> <span>{t('goalMaker.is.' + kind)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
