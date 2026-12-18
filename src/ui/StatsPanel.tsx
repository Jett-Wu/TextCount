/**
 * The statistics tool.
 *
 * Two habits this panel deliberately avoids: printing a dozen rows of `0` before the user has
 * typed anything, and ruling a line under every row. Rows are grouped by what they describe and
 * separated by spacing; the numbers alone carry the alignment.
 */

import { appStore, setCountSettings, useStore, useTranslate } from '../app/state';
import { PRIMARY_METRICS, type CountSettings } from '../core/count';
import { Icon, NumberValue } from './common';

function RuleMenu() {
  const t = useTranslate();
  const settings = useStore(appStore, (state) => state.countSettings);
  const patch = (change: Partial<CountSettings>): void =>
    setCountSettings({ ...settings, ...change });

  return (
    <div class="rules" role="group" aria-label={t('stats.rules.open')}>
      <fieldset class="rules__group">
        <legend class="rules__legend">{t('stats.rules.primary')}</legend>
        {PRIMARY_METRICS.map((metric) => (
          <label class="rules__option" key={metric}>
            <input
              type="radio"
              name="primary-metric"
              value={metric}
              checked={settings.primaryMetric === metric}
              onChange={() => patch({ primaryMetric: metric })}
            />
            <span>{t(`stats.rules.primary.${metric}`)}</span>
          </label>
        ))}
      </fieldset>

      <fieldset class="rules__group" disabled={settings.primaryMetric !== 'mixed'}>
        <legend class="rules__legend">{t('stats.rules.options')}</legend>
        <label class="rules__option">
          <input
            type="checkbox"
            checked={settings.countDigitRuns}
            onChange={(event) => patch({ countDigitRuns: event.currentTarget.checked })}
          />
          <span>{t('stats.rules.digitRuns')}</span>
        </label>
        <label class="rules__option">
          <input
            type="checkbox"
            checked={settings.countPunctuation}
            onChange={(event) => patch({ countPunctuation: event.currentTarget.checked })}
          />
          <span>{t('stats.rules.punctuation')}</span>
        </label>
      </fieldset>

      <details class="inline-help rules__details">
        <summary>{t('stats.rules.definition')}</summary>
        <p class="rules__explain">{t(`stats.rules.explain.${settings.primaryMetric}`)} {t('stats.rules.paragraphs')}</p>
      </details>
    </div>
  );
}

type CountKey = 'han' | 'latinWords' | 'digitRuns' | 'kana' | 'otherWords' | 'punctuation';
const COUNTS: CountKey[] = ['han', 'latinWords', 'digitRuns', 'kana', 'otherWords', 'punctuation'];
const STRUCTURE = ['graphemes', 'graphemesNoWhitespace', 'whitespace', 'lines', 'paragraphs', 'utf16Length'] as const;

export function StatsPanel() {
  const t = useTranslate();
  const stats = useStore(appStore, (state) => state.stats);
  const selection = useStore(appStore, (state) => state.selection);
  const settings = useStore(appStore, (state) => state.countSettings);
  const rulesOpen = useStore(appStore, (state) => state.ruleMenuOpen);
  const computing = useStore(appStore, (state) => state.computing);
  const empty = useStore(appStore, (state) => state.textLength === 0);
  const counts = COUNTS.filter(key =>
    (key !== 'kana' && key !== 'otherWords') || (!computing && stats[key]) || selection?.[key],
  );
  const included = (key: CountKey) => {
    if (settings.primaryMetric === 'charsNoSpace') return undefined;
    if (settings.primaryMetric !== 'mixed') return key === settings.primaryMetric;
    if (key === 'punctuation') return settings.countPunctuation;
    return key !== 'digitRuns' || settings.countDigitRuns;
  };

  const row = (key: CountKey | typeof STRUCTURE[number], counted?: boolean) => {
    if (!selection && (key === 'graphemes' || key === 'paragraphs')) return null;
    const label = key === 'graphemesNoWhitespace' ? 'headline.primary.charsNoSpace' : `stats.metric.${key}` as const;
    return (
      <div class="metrics__row" key={key} data-metric={key}>
        <dt class="metrics__label">
          {counted !== undefined && <span class="metric-dot" data-included={counted} role="img"
            aria-label={t(counted ? 'stats.included' : 'stats.excluded')}
            title={t(counted ? 'stats.included' : 'stats.excluded')} />}
          {t(label)}
        </dt>
        {selection && <dd class="metrics__selection"><NumberValue value={selection[key]} /></dd>}
        <dd class="metrics__value">{empty || computing ? '—' : <NumberValue value={stats[key]} />}</dd>
      </div>
    );
  };

  return (
    <div class="panel-body stats-panel" data-empty={empty} aria-busy={computing}>
      <div class="rule-control">
        <button
          type="button"
          class="rule-trigger"
          aria-label={t('stats.rules.open')}
          aria-expanded={rulesOpen}
          aria-controls="textcount-rules"
          onClick={() => appStore.set({ ruleMenuOpen: !rulesOpen })}
        >
          <span class="rule-trigger__label">{t('stats.rules.open')}</span>
          <span class="rule-trigger__value">
            {t(settings.primaryMetric === 'mixed' ? 'stats.mixed' : `stats.rules.primary.${settings.primaryMetric}`)}
          </span>
          <span class="rule-trigger__chevron" aria-hidden="true">
            <Icon name="chevron" />
          </span>
        </button>

        {/* Keeping the small form mounted lets a closing transition reverse on the next click. */}
        <div id="textcount-rules" class={rulesOpen ? 'rules-reveal rules-reveal--open' : 'rules-reveal'}
          aria-hidden={!rulesOpen} inert={!rulesOpen}>
          <div class="rules-reveal__inner"><RuleMenu /></div>
        </div>
      </div>

      <section class="metrics__group">
        <div class="metric-header">
          <h3 class="panel-heading">{t('stats.group.counts')}</h3>
          {selection && <><span class="metrics__selection">{t('editor.selection')}</span><span>{t('editor.title')}</span></>}
        </div>
        {settings.primaryMetric === 'mixed' && <div class="composition" aria-hidden="true">
          {!computing && counts.filter(key => included(key) && stats[key] > 0).map(key =>
            <span key={key} data-metric={key} style={{ flex: stats[key] }} />)}
        </div>}
        <dl class="metrics">{counts.map(key => row(key, included(key)))}</dl>
      </section>
      <section class="metrics__group" id="textcount-structure" tabIndex={-1}>
        <h3 class="panel-heading">{t('stats.group.structure')}</h3>
        <dl class="metrics">{STRUCTURE.map(key => row(key))}</dl>
      </section>
    </div>
  );
}
