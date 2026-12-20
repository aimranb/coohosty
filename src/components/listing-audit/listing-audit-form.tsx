'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, ImagePlus, LoaderCircle, Lock, X } from 'lucide-react';
import { trackMetaEvent } from '@/components/analytics/meta-pixel';
import { Turnstile } from '@/components/forms/turnstile';
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon';
import { site, type Locale } from '@/config/site';
import { estimatorCities } from '@/lib/estimator';
import { areaFromName, searchAreas } from '@/config/casablanca-areas';
import { followUpSchema, listingAuditSchema, listingTypes, readableLink, MAX_IMAGES, MAX_IMAGE_CHARS, type AuditPreview } from '@/lib/listing-audit';
import styles from './listing-audit.module.css';

export type PaymentDetails = { beneficiary: string; bank: string; rib: string } | null;
type Order = { id: string; key: string; number: string; amount: number };
type Result = { order: Order; preview: AuditPreview | null; manual?: boolean };
type Image = { mediaType: 'image/jpeg'; data: string; url: string };

const fields = { listingUrl: '', title: '', description: '', city: 'Casablanca', cityOther: '', areaId: '', areaOther: '', type: 'apartment', bedrooms: '2', nightlyPrice: '', instantBook: '', cancellation: '', minNights: '', calendarMonths: '', rating: '', reviews: '', fullName: '', phone: '', email: '' };
type Fields = typeof fields;

// Réduit chaque capture (1400 px, JPEG) pour rester sous la limite d'envoi et réduire le coût de l'analyse.
async function compress(file: File): Promise<Image> {
  const bitmap = await createImageBitmap(file);
  for (const [size, quality] of [[1400, 0.82], [1100, 0.7], [900, 0.6]] as const) {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', quality);
    const data = url.slice(url.indexOf(',') + 1);
    if (data.length <= MAX_IMAGE_CHARS) { bitmap.close(); return { mediaType: 'image/jpeg', data, url }; }
  }
  bitmap.close();
  throw new Error('too large');
}

const subscribe = () => () => {};

type FollowUp = { id: string; key: string; initial: Partial<Fields> };
export function ListingAuditForm({ locale, payment, followUp }: { locale: Locale; payment: PaymentDetails; followUp?: FollowUp }) {
  const t = useTranslations('listingAudit');
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [values, setValues] = useState<Fields>({ ...fields, ...followUp?.initial });
  const [images, setImages] = useState<Image[]>([]);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [areaOpen, setAreaOpen] = useState(false);
  const airbnb = readableLink(values.listingUrl.trim());
  const areaSuggestions = useMemo(() => (values.areaId ? [] : searchAreas(values.areaOther)), [values.areaId, values.areaOther]);
  const submissionKey = useRef('');
  const token = useRef('');
  const honeypot = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (result) { trackMetaEvent('Lead', { content_name: 'listing-audit' }); resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [result]);
  const onToken = useCallback((value: string) => { token.current = value; }, []);

  const set = (name: keyof Fields) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setValues(current => ({ ...current, [name]: event.target.value }));
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!Object.keys(errors).length) return;
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!field) return;
    const details = field.closest('details');
    if (details) details.open = true;
    field.focus({ preventScroll: true });
    (field.closest('label') ?? (field.id === 'la-images' ? field.nextElementSibling : field))?.scrollIntoView({ block: 'center' });
  }, [errors]);
  const message = (code: string) => (['required', 'url', 'phone', 'email', 'consent', 'images', 'tooLong', 'readFailed'].includes(code) ? t(`errors.${code}`) : t('errors.invalid'));
  const fieldError = (name: string) => errors[name] ? <p className={styles.error} id={`${name}-error`}>{message(errors[name])}</p> : null;
  const aria = (name: string) => ({ 'aria-invalid': Boolean(errors[name]), 'aria-describedby': errors[name] ? `${name}-error` : undefined });

  async function addImages(files: FileList | null) {
    if (!files) return;
    setError('');
    const room = MAX_IMAGES - images.length;
    const added: Image[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      try { added.push(await compress(file)); } catch { setError(t('errors.imageRead')); }
    }
    setImages(current => [...current, ...added].slice(0, MAX_IMAGES));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !ready) return;
    submissionKey.current ||= crypto.randomUUID();
    setError('');
    const payload = { ...values, ...(followUp ? { followUp: { id: followUp.id, key: followUp.key } } : {}), images: images.map(({ mediaType, data }) => ({ mediaType, data })), consent, locale, submissionKey: submissionKey.current, honeypot: honeypot.current?.value ?? '', turnstileToken: token.current || undefined };
    const parsed = (followUp ? followUpSchema : listingAuditSchema).safeParse(payload);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])));
      setError(t('errors.form'));
      return;
    }
    setErrors({}); setBusy(true);
    try {
      const response = await fetch('/api/listing-audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (body.error === 'followUp') setError(t('followUnavailable'));
        else if (response.status === 422 && body.fields) { setErrors(body.fields); setError(t('errors.form')); }
        else setError(t(`errors.${response.status === 429 ? 'rate' : body.error === 'verification' ? 'verification' : 'unavailable'}`));
        return;
      }
      if (followUp) {
        window.history.scrollRestoration = 'manual';
        window.location.reload();
        return;
      }
      setResult({ order: body.order, preview: body.preview, manual: body.manual });
    } catch { setError(t('errors.unavailable')); } finally { setBusy(false); }
  }

  if (result) return <div ref={resultRef}><AuditOrder locale={locale} result={result} payment={payment}/></div>;

  return <form ref={formRef} onSubmit={submit} noValidate>
    <section className={styles.card}>
      <h2>{t('section1')}</h2>
      <div className={styles.field} style={{ marginTop: 14 }}><label htmlFor="la-url">{t('fields.listingUrl')}</label><input id="la-url" readOnly={Boolean(followUp)} type="url" inputMode="url" autoComplete="off" placeholder="https://www.airbnb.com/rooms/…" value={values.listingUrl} onChange={set('listingUrl')} {...aria('listingUrl')}/><p className={styles.hint}>{t('fields.listingUrlHint')}</p>{fieldError('listingUrl')}</div>
    </section>
    <details key={airbnb ? 'auto' : 'manual'} className={`${styles.card} ${styles.extras}`} open={!airbnb && Boolean(values.listingUrl) || !!(errors.images || errors.title || errors.description)}>
      <summary>{t('section2')}{airbnb && <span> {t('fields.optional')}</span>}</summary><p className={styles.help}>{t('section2Help')}</p>
      <div className={styles.grid}>
        <div className={`${styles.field} ${styles.full}`}><label htmlFor="la-title">{t('fields.title')}{airbnb && <> <span className={styles.optional}>{t('fields.airbnbOptional')}</span></>}</label><input id="la-title" value={values.title} onChange={set('title')} maxLength={200} {...aria('title')}/>{fieldError('title')}</div>
        <div className={`${styles.field} ${styles.full}`}><label htmlFor="la-description">{t('fields.description')} <span className={styles.optional}>{t('fields.optional')}</span></label><textarea id="la-description" value={values.description} onChange={set('description')} maxLength={8000} {...aria('description')}/>{fieldError('description')}</div>
        <div className={`${styles.field} ${styles.full}`}>
          <span className={styles.label}>{t('fields.images')}{airbnb && <> <span className={styles.optional}>{t('fields.airbnbOptional')}</span></>}</span>
          <p className={styles.hint} style={{ marginTop: 0, marginBottom: 10 }}>{t('guideIntro')}</p>
          <ol className={styles.guide}>{(t.raw('guide') as { title: string; where: string }[]).map((step, index) => <li key={index} data-done={images.length > index || undefined}><span className={styles.guideNumber}>{images.length > index ? '✓' : index + 1}</span><span><strong>{step.title}</strong><small>{step.where}</small></span></li>)}</ol>
          <input id="la-images" className={styles.fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={images.length >= MAX_IMAGES} onChange={event => { void addImages(event.target.files); event.target.value = ''; }} {...aria('images')}/>
          <label htmlFor="la-images" className={styles.uploadButton} data-disabled={images.length >= MAX_IMAGES}><ImagePlus size={20}/>{t('addImages')} ({images.length}/{MAX_IMAGES})</label>
          {images.length > 0 && <div className={styles.thumbs}>{images.map((image, index) => <div className={styles.thumb} key={image.url.slice(-40) + index}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt=""/>
              <button type="button" aria-label={t('fields.remove')} onClick={() => setImages(current => current.filter((_, item) => item !== index))}><X size={13}/></button></div>)}</div>}
          <p className={styles.hint}>{t('fields.imagesHint')}</p><p className={styles.hint}>{t('screenshotHow')}</p>{fieldError('images')}
        </div>
      </div>
    </details>
    <section className={styles.card}>
      <h2>{t('section3')}</h2>
      <fieldset disabled={Boolean(followUp)} className={styles.grid} style={{ marginTop: 14, padding: 0, border: 0, minWidth: 0 }}>
        <div className={styles.field}><label htmlFor="la-city">{t('fields.city')}</label><select id="la-city" value={values.city} onChange={event => setValues(current => ({ ...current, city: event.target.value, areaId: '', areaOther: '' }))}>{estimatorCities.map(city => <option key={city} value={city}>{city}</option>)}<option value="other">{t('fields.otherCity')}</option></select></div>
        {values.city === 'Casablanca' && <div className={styles.field}>
          <label htmlFor="la-area">{t('fields.area')}</label>
          <div className={styles.areaBox}><input id="la-area" role="combobox" aria-autocomplete="list" aria-expanded={areaOpen} aria-controls="la-area-list" autoComplete="off" placeholder={t('fields.areaPlaceholder')} value={values.areaOther} maxLength={80}
            onFocus={() => setAreaOpen(true)} onBlur={() => setTimeout(() => setAreaOpen(false), 150)} onKeyDown={event => { if (event.key === 'Escape') setAreaOpen(false); }}
            onChange={event => { const text = event.target.value; setAreaOpen(true); setValues(current => ({ ...current, areaOther: text, areaId: areaFromName(text)?.id ?? '' })); }} {...aria('areaId')}/>
          {areaOpen && areaSuggestions.length > 0 && <ul id="la-area-list" role="listbox" className={styles.suggestions}>{areaSuggestions.map(area => <li key={area.id} role="option" aria-selected={values.areaId === area.id}><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { setValues(current => ({ ...current, areaId: area.id, areaOther: area.name })); setAreaOpen(false); }}>{area.name}</button></li>)}</ul>}</div>
          <p className={styles.hint}>{values.areaId ? t('fields.areaKnown') : values.areaOther.trim().length >= 2 ? t('fields.areaUnknownData') : t('fields.areaHelp')}</p>{fieldError('areaId')}
        </div>}
        {values.city === 'other' && <div className={styles.field}><label htmlFor="la-city-other">{t('fields.cityOther')}</label><input id="la-city-other" value={values.cityOther} onChange={set('cityOther')} maxLength={80} {...aria('cityOther')}/>{fieldError('cityOther')}</div>}
        <div className={styles.field}><label htmlFor="la-type">{t('fields.type')}</label><select id="la-type" value={values.type} onChange={set('type')}>{listingTypes.map(type => <option key={type} value={type}>{t(`types.${type}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-bedrooms">{t('fields.bedrooms')}</label><select id="la-bedrooms" value={values.bedrooms} onChange={set('bedrooms')}><option value="0">{t('fields.studio')}</option>{[1, 2, 3, 4, 5, 6].map(count => <option key={count} value={count}>{count}</option>)}</select></div>
      </fieldset>
      <p className={styles.help} style={{ marginTop: 18 }}>{t('settingsHelp')}</p>
      <div className={styles.grid}>
        <div className={styles.field}><label htmlFor="la-price">{t('fields.nightlyPrice')}</label><input id="la-price" type="number" inputMode="numeric" min={1} value={values.nightlyPrice} onChange={set('nightlyPrice')} {...aria('nightlyPrice')}/>{fieldError('nightlyPrice')}</div>
        <div className={styles.field}><label htmlFor="la-instant">{t('fields.instantBook')}</label><select id="la-instant" value={values.instantBook} onChange={set('instantBook')}><option value="">{t('fields.notSure')}</option><option value="yes">{t('fields.instantYes')}</option><option value="no">{t('fields.instantNo')}</option></select></div>
        <div className={styles.field}><label htmlFor="la-cancellation">{t('fields.cancellation')}</label><select id="la-cancellation" value={values.cancellation} onChange={set('cancellation')}><option value="">{t('fields.notSure')}</option>{(['flexible', 'moderate', 'strict'] as const).map(value => <option key={value} value={value}>{t(`fields.cancellation_${value}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-min-nights">{t('fields.minNights')}</label><select id="la-min-nights" value={values.minNights} onChange={set('minNights')}><option value="">{t('fields.notSure')}</option>{(['1', '2', '3'] as const).map(value => <option key={value} value={value}>{t(`fields.minNights_${value}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-calendar">{t('fields.calendarMonths')}</label><select id="la-calendar" value={values.calendarMonths} onChange={set('calendarMonths')}><option value="">{t('fields.notSure')}</option>{(['1', '3', '6', '12'] as const).map(value => <option key={value} value={value}>{t(`fields.calendarMonths_${value}`)}</option>)}</select></div>
      </div>
      <details className={styles.more} open={Boolean(errors.rating || errors.reviews) || undefined}>
        <summary>{t('moreDetails')}</summary>
        <div className={styles.grid} style={{ marginTop: 14 }}>
          <div className={styles.field}><label htmlFor="la-rating">{t('fields.rating')}</label><input id="la-rating" type="number" inputMode="decimal" min={0} max={5} step="0.01" value={values.rating} onChange={set('rating')} {...aria('rating')}/>{fieldError('rating')}</div>
          <div className={styles.field}><label htmlFor="la-reviews">{t('fields.reviews')}</label><input id="la-reviews" type="number" inputMode="numeric" min={0} value={values.reviews} onChange={set('reviews')} {...aria('reviews')}/>{fieldError('reviews')}</div>
        </div>
      </details>
    </section>
    <section className={styles.card}>
      {!followUp && <><h2>{t('section4')}</h2><p className={styles.help}>{t('contactHelp')}</p></>}
      <div className={styles.grid}>
        {!followUp && <><div className={styles.field}><label htmlFor="la-name">{t('fields.fullName')}</label><input id="la-name" autoComplete="name" value={values.fullName} onChange={set('fullName')} {...aria('fullName')}/>{fieldError('fullName')}</div>
        <div className={styles.field}><label htmlFor="la-phone">{t('fields.phone')}</label><input id="la-phone" type="tel" autoComplete="tel" placeholder="+212 6…" value={values.phone} onChange={set('phone')} {...aria('phone')}/>{fieldError('phone')}</div>
        <div className={`${styles.field} ${styles.full}`}><label htmlFor="la-email">{t('fields.email')} <span className={styles.optional}>{t('fields.optional')}</span></label><input id="la-email" type="email" autoComplete="email" value={values.email} onChange={set('email')} {...aria('email')}/>{fieldError('email')}</div></>}
        <label className={`${styles.consent} ${styles.full}`}><input type="checkbox" {...aria('consent')} checked={consent} onChange={event => setConsent(event.target.checked)}/>{followUp ? t('followConsent') : t('fields.consent')}</label>{fieldError('consent')}
        <input ref={honeypot} className="honeypot" tabIndex={-1} autoComplete="off" aria-hidden="true" name="company"/>
        <Turnstile onToken={onToken}/>
      </div>
      <button className={`button ${styles.submit}`} type="submit" disabled={!ready || busy}>{busy ? <><LoaderCircle className="spinner" size={18}/>{t('analysing')}</> : <>{followUp ? t('followSubmit') : t('submit')}<ArrowRight size={18}/></>}</button>
      <p className={styles.hint} style={{ textAlign: 'center', marginTop: 10 }}>{followUp ? t('followNote') : t('submitNote')}</p>
      {busy && <p className={styles.waiting} role="status">{t('analysingText')}</p>}
      {error && <p className={styles.alert} role="alert">{error}</p>}
    </section>
  </form>;
}

export function AuditOrder({ locale, result, payment }: { locale: Locale; result: Result; payment: PaymentDetails }) {
  const t = useTranslations('listingAudit');
  const { order, preview } = result;
  const link = `/${locale}/audit-annonce/${order.id}?k=${order.key}`;
  const whatsapp = `${site.whatsapp}?text=${encodeURIComponent(t('whatsappMessage', { amount: order.amount, order: order.number }))}`;
  const number = (value: number) => value.toLocaleString('fr-FR');
  return <div>
    <section className={styles.card}>
      {preview ? <>
        <p className="eyebrow"><span className="dot"/>{t('previewTitle').toUpperCase()}</p>
        <div className={styles.scoreRow} style={{ marginTop: 16 }}>
          <div className={styles.score}><div><strong>{preview.score ?? '—'}</strong><span>{t('outOf')}</span></div></div>
          <div style={{ flex: 1, minWidth: 220 }}><p className={styles.verdict}>{preview.verdict}</p><p>{t('fixesFound', { count: preview.fixesCount })}</p>{preview.revenue && <p style={{ marginTop: 4 }}>{preview.revenue.low === preview.revenue.high ? t('singleRevenue', { value: number(preview.revenue.low) }) : t('revenue', { low: number(preview.revenue.low), high: number(preview.revenue.high) })}</p>}</div>
        </div>
        <p className={styles.help}>{t('coverage', preview.coverage)}{preview.photosChecked !== undefined && <> · {t('photosChecked', { count: preview.photosChecked })}</>}</p>
        {preview.rates && preview.base && <p className={styles.hint}>{preview.rates.low === preview.rates.high
          ? t('singleRate', { price: preview.base, rate: preview.rates.low })
          : t('assumptions', { price: preview.base, low: preview.rates.low, high: preview.rates.high })}</p>}
        {preview.comparison && <p className={styles.hint}>{t('reference', preview.comparison)}</p>}
        {preview.unknownLabels?.length > 0 && <p className={styles.hint} style={{ marginTop: 12 }}>{t('unknownHint', { items: preview.unknownLabels.join(', ') })}</p>}
        {preview.topFix && <div className={styles.locked}><strong style={{ fontSize: 13 }}>{t('topFix')} · {preview.topFix.label}</strong><p style={{ fontSize: 13, marginTop: 6 }}>{preview.topFix.fix}</p></div>}
        <div className={styles.locked}><strong style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><Lock size={14}/>{t('lockedTitle')}</strong>{preview.fixLabels.length > 1 && <ol start={2}>{preview.fixLabels.slice(1).map(label => <li key={label}>{label} — <span className={styles.blur} aria-hidden="true">xxxxxxxx xxxxxx xxxxxxx</span></li>)}</ol>}<p className={styles.hint} style={{ marginTop: 10 }}>{t('includes')}</p></div>
      </> : <><h2>{t('manualTitle')}</h2><p className={styles.help} style={{ marginBottom: 0 }}>{t('manualText')}</p></>}
    </section>
    <OrderCard order={order} payment={payment} whatsapp={whatsapp} link={link}/>
  </div>;
}

export function OrderCard({ order, payment, whatsapp, link }: { order: Order | Omit<Order, 'key' | 'id'>; payment: PaymentDetails; whatsapp: string; link?: string }) {
  const t = useTranslations('listingAudit');
  return <section className={`${styles.card} ${styles.order}`}>
    <h2>{t('orderTitle')}</h2><p className={styles.help}>{t('deducted')}</p>
    <div className={styles.orderLine}><span>{t('orderNumber')}</span><strong>{order.number}</strong></div>
    <div className={styles.orderLine}><span>{t('amount')}</span><strong>{t('amountValue', { amount: order.amount })}</strong></div>
    {payment ? <>
      <div className={styles.orderLine}><span>{t('beneficiary')}</span><strong>{payment.beneficiary}</strong></div>
      {payment.bank && <div className={styles.orderLine}><span>{t('bank')}</span><strong>{payment.bank}</strong></div>}
      <div className={styles.orderLine}><span>{t('rib')}</span><strong><bdi>{payment.rib}</bdi></strong></div>
      <div className={styles.orderLine}><span>{t('reference')}</span><strong>{order.number}</strong></div>
    </> : <p className={styles.help} style={{ marginTop: 10 }}>{t('ribMissing')}</p>}
    <div className={styles.buttons}>{payment && <CopyDetails text={t('copyText', { beneficiary: payment.beneficiary, rib: payment.rib, order: order.number, amount: order.amount })} label={t('copyRib')} done={t('copied')}/>}<a className="button" href={whatsapp} target="_blank" rel="noopener noreferrer"><WhatsAppIcon width={16} height={16}/>{t('payWhatsapp')}</a>{link && <a className="button button-outline" href={link}>{t('auditLink')}<ArrowRight size={15}/></a>}</div>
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
