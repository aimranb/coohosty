'use client';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, Check, LoaderCircle, Lock } from 'lucide-react';
import { trackAdEvent } from '@/components/analytics/meta-pixel';
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon';
import { site, type Locale } from '@/config/site';
import { contactSchema, REVIEW_LIMIT, type AuditPreview, type AuditTeaser } from '@/lib/listing-audit';
import { OPEN_MONTHS } from '@/config/casablanca-market';
import { numberLocale } from '@/lib/number-locale';
import { placeLabel } from '@/config/casablanca-places';
import { updateSaved } from '@/lib/saved-score';
import { Offer } from './audit-landing';
import { choices, useChoiceLabel, type AnswerName, type Answers, type ChoiceName } from './waiting-questions';
import ui from './audit-landing.module.css';
import styles from './listing-audit.module.css';

export type PaymentDetails = { beneficiary: string; bank: string; rib: string } | null;
export type Order = { id: string; key: string; number: string; amount: number };
export type Result = { order: Order; preview: AuditPreview | null; /** Analyse prête, note retenue jusqu'au numéro WhatsApp. */ teaser?: AuditTeaser | null; manual?: boolean; unlocked?: boolean; /** Questions déjà posées pendant l'analyse : elles ne reviennent pas sous la note. */ seen?: AnswerName[] };

export async function sendAudit(path: string, body: object): Promise<{ status: number; body: { preview?: AuditPreview | null; teaser?: AuditTeaser | null; fields?: Record<string, string>; state?: 'ready' | 'running' | 'failed'; unlocked?: boolean } }> {
  const response = await fetch(`/api/listing-audit/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

/** Résultat gratuit : le prénom et le numéro WhatsApp d'abord, puis la note et la première correction. */
export function AuditOrder({ locale, result, payment }: { locale: Locale; result: Result; payment: PaymentDetails }) {
  const t = useTranslations('listingAudit');
  const { order } = result;
  const number = (value: number) => value.toLocaleString(numberLocale(locale), { maximumFractionDigits: 1 });
  const [preview, setPreview] = useState(result.preview);
  const [unlocked, setUnlocked] = useState(result.unlocked !== false);
  const teaser = !unlocked && !preview ? result.teaser ?? null : null;
  const score = preview?.score ?? null;
  const top = useRef<HTMLElement>(null);
  // Le numéro est laissé : la note prend la place du formulaire, en haut de l'écran.
  const show = (next: AuditPreview | null) => {
    if (next) { setPreview(next); trackAdEvent('ViewContent', { content_name: 'Coohosty Score' }); }
    setUnlocked(true);
    requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  };
  useEffect(() => { updateSaved(order.id, score); }, [order.id, score]);
  const ask = (preview?.ask ?? []).filter(id => !(id === 'price' ? ['nightlyPrice' as const] : id === 'nights' ? ['bookedNights' as const] : asked[id]).every(name => result.seen?.includes(name)));
  const link = `/${locale}/audit-annonce/${order.id}?k=${order.key}`;
  const whatsapp = `${site.whatsapp}?text=${encodeURIComponent(t('whatsappMessage', { amount: order.amount, order: order.number }))}`;
  const first = preview?.fixIds[0];
  const firstLabel = first ? preview?.cleaning && first === 'reviews' ? t('flow.cleaning') : t(`criteria.${first}`) : null;
  return <div>
    <section className={styles.card} ref={top} tabIndex={-1}>
      {preview ? <>
        <div className={styles.result}>
          <div className={styles.gauge} dir="ltr" style={{ '--score': preview.score ?? 0 } as React.CSSProperties}><div><strong aria-live="polite">{preview.score ?? '—'}</strong><span>{t('outOf')}</span></div></div>
          <div>
            <p className={styles.resultLabel}>{preview.provisional ? t('provisionalTitle') : t('previewTitle')}</p>
            <h2 className={styles.resultVerdict}>{preview.level ? t(`verdicts.${preview.level}`) : preview.verdict}</h2>
            <p>{t('fixesFound', { count: preview.fixesCount })} · {t('coverage', preview.coverage)}{preview.photosChecked ? <> · {t('photosChecked', { count: preview.photosChecked })}</> : null}</p>
          </div>
        </div>
        {preview.provisional && <p className={styles.help} role="status">{t('provisionalText')}</p>}
        {preview.reviewLimit && <p className={styles.help}>{t('reviewLimit', { limit: REVIEW_LIMIT })}</p>}
        <dl className={styles.stakes}>
          {preview.reach !== null && preview.score !== null && preview.reach > preview.score && <div><dt>{t('reach')}</dt><dd><span dir="ltr">{preview.score} <ArrowRight size={18} aria-hidden="true"/> <b>{preview.reach}</b></span></dd></div>}
          {preview.income && <div><dt>{t('flow.incomeLabel', { nights: preview.income.nights, price: number(preview.income.price) })}</dt><dd><b>{t('flow.incomeValue', { value: number(preview.income.current) })}</b></dd></div>}
          {preview.gain && preview.gain.high > 0 && <div><dt>{t(preview.income ? 'gainLabel' : 'flow.gainMarket')}</dt><dd><b>{t('gainValue', { low: number(preview.gain.low), high: number(preview.gain.high) })}</b></dd></div>}
        </dl>
        {preview.gain && preview.gain.high > 0 && <p className={styles.hint}>{preview.income ? t('flow.gainOwn', { value: number(preview.income.reference) }) : t('gainNote')}</p>}
        <Evidence preview={preview} locale={locale}/>
        {preview.topFix?.fix && first && <div className={styles.free}><strong>{t('topFix')} · {firstLabel}</strong><p dir="auto">{preview.topFix.fix}</p></div>}
      </> : teaser ? <div className={styles.result}>
        <div className={`${styles.gauge} ${styles.gaugeLocked}`}><div><Lock size={34} aria-hidden="true"/><span dir="ltr">{t('outOf')}</span></div></div>
        <div>
          <p className={styles.resultLabel}>{t('previewTitle')}</p>
          <h2 className={styles.resultVerdict}>{t('flow.gateReady')}</h2>
          <p>{[teaser.fixes > 0 && t('fixesFound', { count: teaser.fixes }), teaser.photos > 0 && t('photosChecked', { count: teaser.photos })].filter(Boolean).join(' · ')}</p>
        </div>
      </div> : <><h2>{t('manualTitle')}</h2><p className={styles.help} style={{ marginBottom: 0 }}>{unlocked ? t('manualText') : t('flow.manualContact')}</p></>}
      {!unlocked && <ContactGate order={order} ready={teaser !== null} onDone={show}/>}
    </section>
    {preview && ask.length > 0 && <QuickQuestions order={order} ask={ask} onDone={setPreview}/>}
    {preview && <section className={styles.card}>
      {preview.fixIds.length > 1 && <div className={styles.lockedList} style={{ marginTop: 0 }}><strong>{t('lockedTitle')}</strong>
        <ul>{preview.fixIds.slice(1).map((id, index) => <li key={id}><Lock size={15} aria-hidden="true"/><span>{t(`criteria.${id}`)}</span><b><bdi>+{number(preview.fixGains[index + 1])}</bdi> {t('flow.points')}</b></li>)}</ul>
        <p className={styles.hint}>{t('includes')}</p>
        <a className={ui.primary} href="#audit-order">{t('orderTitle')} · {t('amountValue', { amount: order.amount })}<ArrowRight size={18}/></a>
      </div>}
      {preview.revenue && <details className={styles.more}><summary>{t('landing.q2')}</summary>
        <p className={styles.hint}>{preview.revenue.low === preview.revenue.high ? t('singleRevenue', { value: number(preview.revenue.low) }) : t('revenue', { low: number(preview.revenue.low), high: number(preview.revenue.high) })}</p>
        {preview.rates && preview.base && <p className={styles.hint}>{preview.rates.low === preview.rates.high
          ? t('singleRate', { price: preview.base, rate: preview.rates.low })
          : t('assumptions', { price: preview.base, low: preview.rates.low, high: preview.rates.high })}{preview.prudent && <> {t('flow.prudent', { basis: preview.prudent, months: OPEN_MONTHS })}</>}</p>}
        {preview.comparison && <p className={styles.hint}>{t('marketReference', { ...preview.comparison, name: placeLabel(preview.comparison.name, locale) })}</p>}
        <div className={ui.confidence} data-level={preview.confidence}>
          <strong>{t('landing.' + preview.confidence)}</strong>
          <span>{t('landing.' + preview.confidence + 'Help')}</span>
        </div>
      </details>}
      {preview.unknownIds.length > 0 && <p className={styles.hint} style={{ marginTop: 14 }}>{t('unknownHint', { items: preview.unknownIds.map(id => t(`criteria.${id}`)).join(', ') })}</p>}
    </section>}
    {unlocked && <>
      {preview && <Offer/>}
      <OrderCard order={order} payment={payment} whatsapp={whatsapp} link={link}/>
    </>}
  </div>;
}

/** La photo du propriétaire avec ce qu'il faut y corriger, puis son annonce face à celles de son quartier. */
function Evidence({ preview, locale }: { preview: AuditPreview; locale: Locale }) {
  const t = useTranslations('listingAudit.flow');
  const [broken, setBroken] = useState(false);
  const { cover, versus } = preview;
  const rows = versus ? (['photos', 'amenities'] as const).filter(id => versus[id][0] > 0).map(id => ({ id, own: versus[id][0], area: versus[id][1] })) : [];
  const showCover = cover && !broken;
  if (!showCover && !rows.length) return null;
  return <div className={styles.evidence}>
    {showCover && <figure>
      {/* La photo vient du serveur d'Airbnb et n'est pas copiée sur le site. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover.url} alt={t('coverAlt')} referrerPolicy="no-referrer" onError={() => setBroken(true)}/>
      <figcaption><strong data-level={cover.level}>{t(`cover_${cover.level}`)}</strong><p dir="auto">{cover.observation}</p></figcaption>
    </figure>}
    {rows.length > 0 && versus && <div className={styles.versus}>
      <h3>{t('versusTitle', { name: placeLabel(versus.name, locale) })}</h3>
      <dl>{rows.map(row => { const max = Math.max(row.own, row.area); return <div key={row.id}>
        <dt>{t(row.id)}</dt>
        <dd data-own data-low={row.own < row.area || undefined}><span>{t('you')}</span><i><i style={{ width: `${row.own / max * 100}%` }}/></i><b>{row.own}</b></dd>
        <dd><span>{versus.wholeCity ? placeLabel(versus.name, locale) : t('area')}</span><i><i style={{ width: `${row.area / max * 100}%` }}/></i><b>{row.area}</b></dd>
      </div>; })}</dl>
      <p className={styles.hint}>{t('versusNote', { count: versus.count })}</p>
    </div>}
  </div>;
}

function ContactGate({ order, ready, onDone }: { order: Order; ready: boolean; onDone: (preview: AuditPreview | null) => void }) {
  const t = useTranslations('listingAudit');
  const [values, setValues] = useState({ fullName: '', phone: '' });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const message = (name: string) => errors[name] && <p className={styles.error} id={`${name}-error`}>{errors[name] === 'consent' ? t('flow.gateConsent') : t(`errors.${['required', 'phone'].includes(errors[name]) ? errors[name] : 'invalid'}`)}</p>;
  const aria = (name: string) => ({ 'aria-invalid': Boolean(errors[name]), 'aria-describedby': errors[name] ? `${name}-error` : undefined });
  const forget = (name: string) => setErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== name)));
  const input = (name: 'fullName' | 'phone') => ({ value: values[name], onChange: (event: React.ChangeEvent<HTMLInputElement>) => { const value = event.target.value; forget(name); setValues(current => ({ ...current, [name]: value })); }, ...aria(name) });
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const contact = contactSchema.safeParse({ ...values, consent });
    if (!contact.success) { setErrors(Object.fromEntries(contact.error.issues.map(issue => [String(issue.path[0]), issue.message]))); return; }
    setBusy(true); setFailed(false);
    try {
      const response = await sendAudit('contact', { id: order.id, key: order.key, ...contact.data });
      if (response.status === 422 && response.body.fields) setErrors(response.body.fields);
      else if (response.status !== 200) setFailed(true);
      else { trackAdEvent('CompleteRegistration', { content_name: 'Coohosty Score' }); onDone(response.body.preview ?? null); return; }
    } catch { setFailed(true); }
    setBusy(false);
  }
  return <form className={styles.gate} onSubmit={submit} noValidate>
    <h3>{ready ? t('flow.gateTitle') : t('flow.gateManual')}</h3>
    {ready && <p>{t('flow.gateText')}</p>}
    <div className={styles.grid}>
      <div className={styles.field}><label htmlFor="la-name">{t('flow.name')}</label><input id="la-name" autoComplete="given-name" {...input('fullName')}/>{message('fullName')}</div>
      <div className={styles.field}><label htmlFor="la-phone">{t('fields.phone')}</label><input id="la-phone" type="tel" autoComplete="tel" placeholder="+212 6…" {...input('phone')}/>{message('phone')}</div>
    </div>
    <label className={styles.consent}><input type="checkbox" checked={consent} onChange={event => { setConsent(event.target.checked); forget('consent'); }} {...aria('consent')}/>{t('flow.consent')}</label>{message('consent')}
    <button className={ui.primary} type="submit" disabled={busy}>{busy ? <LoaderCircle className="spinner" size={18}/> : null}{ready ? t('flow.gateSubmit') : t('flow.gateManualSubmit')}<ArrowRight size={18}/></button>
    <p className={styles.gateNote}>{t('flow.gateNote')}</p>
    {failed && <p className={styles.alert} role="alert">{t('errors.unavailable')}</p>}
  </form>;
}

type Ask = AuditPreview['ask'][number];
const asked: Record<Exclude<Ask, 'price' | 'nights'>, ChoiceName[]> = { instant: ['instantBook'], selfcheckin: ['selfCheckin'], calendar: ['calendarMonths', 'minNights'], cancellation: ['cancellation'] };

/** Réglages qu'Airbnb ne montre pas : une réponse d'un geste, et la note est recalculée tout de suite. */
function QuickQuestions({ order, ask, onDone }: { order: Order; ask: readonly Ask[]; onDone: (preview: AuditPreview) => void }) {
  const t = useTranslations('listingAudit');
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const label = useChoiceLabel();
  const questions = ask.flatMap(id => id === 'price' || id === 'nights' ? [] : asked[id]);
  const answered = Object.values(answers).some(Boolean);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !answered) return;
    setBusy(true); setFailed(false);
    try {
      const response = await sendAudit('complete', { id: order.id, key: order.key, ...answers });
      if (response.status === 200 && response.body.preview) { onDone(response.body.preview); setBusy(false); return; }
    } catch { /* message ci-dessous */ }
    setFailed(true); setBusy(false);
  }
  return <form className={`${styles.card} ${styles.quick}`} onSubmit={submit} noValidate>
    <h2>{t('flow.askTitle')}</h2>
    <p className={styles.help}>{t('flow.askText')}</p>
    {questions.map(name => <fieldset key={name}><legend>{t(`flow.ask_${name}`)}</legend>
      <div>{choices[name].map(value => <label key={value}><input type="radio" name={name} value={value} checked={answers[name] === value} onChange={() => setAnswers(current => ({ ...current, [name]: value }))}/><span>{answers[name] === value && <Check size={15} aria-hidden="true"/>}{label(name, value)}</span></label>)}</div>
    </fieldset>)}
    {ask.includes('price') && <div className={styles.field} style={{ marginTop: 18 }}><label htmlFor="la-quick-price">{t('fields.nightlyPrice')}</label><input id="la-quick-price" type="number" inputMode="numeric" min={1} max={100000} value={answers.nightlyPrice ?? ''} onChange={event => { const nightlyPrice = event.target.value; setAnswers(current => ({ ...current, nightlyPrice })); }}/></div>}
    {ask.includes('nights') && <div className={styles.field} style={{ marginTop: 18 }}><label htmlFor="la-quick-nights">{t('fields.bookedNights')}</label><input id="la-quick-nights" type="number" inputMode="numeric" min={0} max={30} step={1} value={answers.bookedNights ?? ''} onChange={event => { const bookedNights = event.target.value; setAnswers(current => ({ ...current, bookedNights })); }}/><p className={styles.hint}>{t('flow.nightsWhy')}</p></div>}
    <button className={ui.primary} type="submit" disabled={!answered || busy}>{busy && <LoaderCircle className="spinner" size={18}/>}{t('flow.askSubmit')}</button>
    {failed && <p className={styles.alert} role="alert">{t('errors.unavailable')}</p>}
  </form>;
}

export function OrderCard({ order, payment, whatsapp, link }: { order: Order | Omit<Order, 'key' | 'id'>; payment: PaymentDetails; whatsapp: string; link?: string }) {
  const t = useTranslations('listingAudit');
  const [declared, setDeclared] = useState(false);
  // WhatsApp s'ouvre dans tous les cas : l'enregistrement prévient l'équipe, il ne bloque jamais le client.
  const declare = () => {
    if (!payment || !('key' in order) || declared) return;
    setDeclared(true);
    fetch('/api/listing-audit/declare', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: order.id, key: order.key }) }).catch(() => setDeclared(false));
  };
  return <section id="audit-order" className={`${styles.card} ${styles.order}`}>
    <h2>{t('orderTitle')}</h2>
    <p className={styles.service}>{t('flow.service')}</p>
    <ul className={styles.serviceList}>{(['one', 'two', 'three'] as const).map(id => <li key={id}><Check size={17} aria-hidden="true"/>{t(`flow.service_${id}`)}</li>)}</ul>
    <p className={styles.help}>{t('flow.serviceLimit')} {t('deducted')}</p>
    <div className={styles.orderLine}><span>{t('orderNumber')}</span><strong>{order.number}</strong></div>
    <div className={styles.orderLine}><span>{t('amount')}</span><strong>{t('amountValue', { amount: order.amount })}</strong></div>
    {payment ? <>
      <div className={styles.orderLine}><span>{t('beneficiary')}</span><strong>{payment.beneficiary}</strong></div>
      {payment.bank && <div className={styles.orderLine}><span>{t('bank')}</span><strong>{payment.bank}</strong></div>}
      <div className={styles.orderLine}><span>{t('rib')}</span><strong><bdi>{payment.rib}</bdi></strong></div>
      <div className={styles.orderLine}><span>{t('transferReference')}</span><strong>{order.number}</strong></div>
    </> : <p className={styles.help} style={{ marginTop: 10 }}>{t('ribMissing')}</p>}
    <div className={styles.buttons}>{payment && <CopyDetails text={t('copyText', { beneficiary: payment.beneficiary, rib: payment.rib, order: order.number, amount: order.amount })} label={t('copyRib')} done={t('copied')}/>}<a className="button" href={payment ? whatsapp : `${site.whatsapp}?text=${encodeURIComponent(t('askRibMessage', { amount: order.amount, order: order.number }))}`} target="_blank" rel="noopener noreferrer" onClick={declare}><WhatsAppIcon width={16} height={16}/>{payment ? t('payWhatsapp') : t('askRib')}</a>{link && <a className="button button-outline" href={link}>{t('auditLink')}<ArrowRight size={15}/></a>}</div>
    {declared && <p className={styles.declared} role="status"><Check size={17} aria-hidden="true"/>{t('declared')}</p>}
    {link && <p className={styles.hint} style={{ marginTop: 12 }}>{t('auditLinkText')}</p>}
  </section>;
}

// Copie le RIB, le bénéficiaire, le motif et le montant en une fois, pour les coller dans l'application de la banque.
function CopyDetails({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  return <button type="button" className="button button-outline" onClick={copy} aria-live="polite">{copied ? done : label}</button>;
}
