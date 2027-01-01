'use client';
import { useId, useState } from 'react';
import type { Locale } from '@/config/site';
import { airbnbFees } from '@/config/airbnb-fees';
import { demandSignal } from '@/lib/listing-signals';
import { numberLocale } from '@/lib/number-locale';
import { costFloor, costVerdict, priceCalendar, type PriceStage } from '@/lib/price-calendar';
import { reportCopy } from '@/lib/report-copy';
import styles from './report.module.css';

type Props = {
  locale: Locale; today: string; casablanca: boolean; areaId: string; bookedNights: number | null; stages: PriceStage[];
  advised: { base: number; min: number }; fromCurrent: boolean; monthFactor: number[] | null; usualNights: number | null;
};
const parse = (value: string) => { const number = Number(value.replace(',', '.').replace(/\s/g, '')); return value.trim() && Number.isFinite(number) ? number : NaN; };

/** Prix des 60 prochaines nuits et prix minimum selon les coûts. Tout se calcule dans le navigateur, rien n'est envoyé. */
export function PricePlan({ locale, today, casablanca, areaId, bookedNights, stages, advised, fromCurrent, monthFactor, usualNights }: Props) {
  const copy = reportCopy(locale), c = copy.cal, k = copy.cost, id = useId();
  const [booked, setBooked] = useState(bookedNights === null ? '' : String(bookedNights)), [step, setStep] = useState(0);
  const [cleaning, setCleaning] = useState(''), [stay, setStay] = useState('3'), [fixed, setFixed] = useState(''), [rented, setRented] = useState(String(Math.max(1, bookedNights || usualNights || 10)));
  const number = (value: number) => value.toLocaleString(numberLocale(locale), { maximumFractionDigits: 1 });
  const money = (value: number) => copy.money(number(value));
  const nights = parse(booked), known = nights >= 0 && nights <= 30 ? Math.round(nights) : null;
  const rows = priceCalendar({ stage: stages[step], monthFactor, casablanca, areaId, bookedNights: known, today });
  const month = (day: string) => { const name = copy.months[Number(day.slice(5, 7)) - 1]; return locale === 'fr' ? name.toLowerCase() : name; };
  const date = (day: string) => `${Number(day.slice(8))} ${month(day)}`;
  const dates = (from: string, to: string) => from === to ? date(from) : from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} – ${date(to)}` : `${date(from)} – ${date(to)}`;
  const floor = cleaning.trim() && fixed.trim() ? costFloor({ cleaning: parse(cleaning), stay: parse(stay), fixed: parse(fixed), nights: parse(rented) }, advised.base) : null;
  const verdict = floor && costVerdict(floor, advised);
  const field = (name: string, label: string, value: string, set: (value: string) => void, unit?: string) => <label htmlFor={`${id}-${name}`}><span>{label}</span><span className={styles.input}><input id={`${id}-${name}`} inputMode="decimal" autoComplete="off" value={value} maxLength={8} onChange={event => set(event.target.value)}/>{unit && <small>{unit}</small>}</span></label>;
  return <>
    <div className={styles.head}><div><small>{c.label}</small><h3>{c.title}</h3></div></div>
    <p className={styles.lead}>{c.intro} {c.refresh}</p>
    <div className={styles.planControls}>
      {field('booked', c.booked, booked, setBooked)}
      {stages.length > 1 && <label htmlFor={`${id}-step`}><span>{c.stage}</span><select id={`${id}-step`} value={step} onChange={event => setStep(Number(event.target.value))}>
        {stages.map((stage, index) => <option key={index} value={index}>{stage.seasonal ? c.advised : copy.step(index + 1)} · {money(stage.base)}</option>)}</select></label>}
    </div>
    {fromCurrent && step < stages.length - 1 && demandSignal(known)?.kind === 'high' && <p className={styles.demand}>{c.stepFull}</p>}
    <table className={styles.nights}>
      <thead><tr><th scope="col">{c.nights}</th><th scope="col">{c.price}</th><th scope="col">{c.why}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.from} data-reason={row.reason}>
        <th scope="row">{dates(row.from, row.to)}<small>{c.count(row.nights)}</small></th>
        <td>{money(row.price)}</td>
        <td>{[c.reasons[row.reason](number(Math.round(row.cut)), row.raise), row.atMin && c.atMin, row.minStay && c.minStay(row.minStay), row.approx && c.approx].filter(Boolean).join(' · ')}</td>
      </tr>)}</tbody>
    </table>
    <p className={styles.note}>{copy.guestPrices} {c.note}</p>

    <div className={styles.cost}>
      <div><h4>{k.title}</h4><p>{k.intro}</p></div>
      <div className={styles.costFields}>
        {field('cleaning', k.cleaning, cleaning, setCleaning, copy.unit)}{field('stay', k.stay, stay, setStay)}
        {field('fixed', k.fixed, fixed, setFixed, copy.unit)}{field('rented', k.nights, rented, setRented)}
      </div>
      <div aria-live="polite">{floor && verdict && <>
        <dl className={styles.floor}><div><dt>{k.full}</dt><dd>{money(floor.full)}</dd></div><div><dt>{k.empty}</dt><dd>{money(floor.empty)}</dd></div></dl>
        <p className={styles.costResult} data-ok={verdict === 'covered' || undefined}>{verdict === 'covered' ? k.covered(money(advised.min)) : verdict === 'raise' ? k.raise(money(advised.min), money(floor.full), money(floor.empty)) : verdict === 'nights' ? k.needNights(money(advised.base), floor.needed!) : k.loss(money(advised.base))}</p>
        <p className={styles.note}>{k.fee(number(airbnbFees.single))}</p>
      </>}</div>
    </div>
  </>;
}
