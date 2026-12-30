// The step Name: what to achieve, one tag of the few offered or of all of them, and six ideas to start from, each a card
// pressed whole. An idea fills in how it is measured, its icon and its tag, and goes on to the next step.
import { useState, type CSSProperties } from 'react';
import { events, yearGoals } from '../../../data';
import { FieldProblems, TextBox } from '../../../editor/fields';
import { offeredTags } from '../../../goals/making';
import { t } from '../../../i18n';
import { Icon } from '../../../icons/Icon';
import { UiIcon } from '../../../icons/UiIcon';
import { MAX_NAME } from '../../../metrics/validate';
import { Chip } from '../../../parts/choices';
import { countTags, tagColor, TagName, tagsThere } from '../../tags';
import { tagOf, withIdea } from './form';
import { IDEA_KEYS, IDEAS, type IdeaKey } from './ideas';
import type { StepProps } from './step';

interface NameProps extends StepProps {
  /** Every tag, on a page of its own. */
  onAllTags: () => void;
  onIdea: () => void;
}

export function NameStep({ form, change, problems, onNext, onAllTags, onIdea }: NameProps) {
  // The ones offered keep their places while one after another is chosen.
  const [offered] = useState(() =>
    offeredTags([...events.flatMap((e) => e.tags), ...yearGoals().flatMap((g) => g.tag ?? [])]),
  );
  const chosen = tagOf(form);
  const tags = tagsThere(chosen === null || offered.includes(chosen) ? offered : [chosen, ...offered]);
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
      <div className="mk-tags" role="group" aria-labelledby="mk-tag">
        <h3 id="mk-tag">{t('goalMaker.tag')}</h3>
        <div className="tagpick">
          {tags.map((tag) => (
            <Chip key={tag} on={tag === chosen} onClick={() => change({ tag: tag === chosen ? null : tag })}>
              {tag === chosen ? <UiIcon name="check" /> : null}
              <TagName tag={tag} dot={tag !== chosen} />
            </Chip>
          ))}
          <Chip onClick={onAllTags}>
            <span className="mk-all">{t('goalMaker.allTags', { count: countTags() })}</span>
            <UiIcon name="chevron-right" />
          </Chip>
        </div>
      </div>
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
