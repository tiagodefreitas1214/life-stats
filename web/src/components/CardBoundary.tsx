// One card's error boundary (step 5.3): if drawing a card throws, that card says so in its place and the rest of the
// page goes on. It tries again once the data changes, so a card whose value was put right draws again without a
// reload. `data-boundary` names the card, for the tests: none may show on any definition the validator accepts.
import { Component, type ReactNode } from 'react';
import { storeVersion } from '../data';
import { t } from '../i18n';

interface Props {
  /** Which card it guards: 'log', 'stats', 'chart', 'records', 'correlations', 'month'. */
  name: string;
  children: ReactNode;
}

interface State {
  /** The store's version when the card failed, or null while it draws. */
  failedAt: number | null;
}

export class CardBoundary extends Component<Props, State> {
  state: State = { failedAt: null };

  static getDerivedStateFromError(): State {
    return { failedAt: storeVersion() };
  }

  componentDidCatch(error: unknown) {
    console.error(`The ${this.props.name} card could not be drawn:`, error);
  }

  render() {
    const { failedAt } = this.state;
    if (failedAt === null || failedAt !== storeVersion()) return this.props.children;
    return (
      <div className="cardfail" role="alert" data-boundary={this.props.name}>
        {t('app.cardFailed')}
      </div>
    );
  }
}
