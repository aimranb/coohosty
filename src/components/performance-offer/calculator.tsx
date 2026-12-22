'use client';

import { useState } from 'react';
import type { Locale } from '@/config/site';
import type { PerformanceOfferCopy } from '@/content/performance-offer';
import { formatMad } from '@/lib/format-mad';
import { performanceShare } from '@/lib/performance-offer';
import styles from './performance-offer.module.css';

type Labels = Pick<PerformanceOfferCopy, 'calcTitle' | 'reference' | 'after' | 'added' | 'share' | 'kept' | 'calcNote' | 'nothing'>;

export function PerformanceCalculator({ locale, copy }: { locale: Locale; copy: Labels }) {
  const [values, setValues] = useState({ reference: 4500, after: 7500 });
  const { added, fee, kept } = performanceShare(values.reference, values.after);
  const top = Math.max(values.reference, values.after);
  const width = (value: number) => ({ width: `${top ? value / top * 100 : 0}%` });
  return <section className={styles.calculator} aria-labelledby="calc-title">
    <h2 id="calc-title">{copy.calcTitle}</h2>
    {(['reference', 'after'] as const).map(name => <div key={name} className={styles.field}>
      <label htmlFor={`calc-${name}`}>{copy[name]}<output htmlFor={`calc-${name}`} dir="ltr">{formatMad(values[name], locale)}</output></label>
      <input id={`calc-${name}`} type="range" min="1000" max="30000" step="500" value={values[name]} aria-valuetext={formatMad(values[name], locale)}
        onChange={event => setValues(current => ({ ...current, [name]: Number(event.target.value) }))}/>
    </div>)}
    <div className={styles.bar} aria-hidden="true">
      <span style={width(top - added)}/><span style={width(kept)}/><span style={width(fee)}/>
    </div>
    <dl aria-live="polite">
      <div><dt>{copy.added}</dt><dd dir="ltr">{formatMad(added, locale)}</dd></div>
      <div data-kind="kept"><dt>{copy.kept}</dt><dd dir="ltr">{formatMad(kept, locale)}</dd></div>
      <div data-kind="fee"><dt>{copy.share}</dt><dd dir="ltr">{formatMad(fee, locale)}</dd></div>
    </dl>
    <p className={styles.note}>{added ? copy.calcNote : <strong>{copy.nothing}</strong>}</p>
  </section>;
}
