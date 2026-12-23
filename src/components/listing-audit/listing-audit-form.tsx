'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight, Link2, ImagePlus, LoaderCircle, Lock, X } from 'lucide-react';
import { trackMetaEvent } from '@/components/analytics/meta-pixel';
import { Turnstile } from '@/components/forms/turnstile';
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon';
import { site, type Locale } from '@/config/site';
import { estimatorCities } from '@/lib/estimator';
import { areaFromName, searchAreas } from '@/config/casablanca-areas';
import { studyZoneFor } from '@/config/casablanca-study';
import { followUpSchema, listingAuditSchema, listingTypes, readableLink, MAX_IMAGES, MAX_IMAGE_CHARS, REVIEW_LIMIT, type AuditPreview } from '@/lib/listing-audit';
import { auditResponse, progressFormat, type AuditStage } from '@/lib/listing-progress';
import { AuditProgress, LandingDetails, LandingHero, Offer } from './audit-landing';
import ui from './audit-landing.module.css';
import styles from './listing-audit.module.css';

export type PaymentDetails = { beneficiary: string; bank: string; rib: string } | null;
type Order = { id: string; key: string; number: string; amount: number };
type Result = { order: Order; preview: AuditPreview | null; manual?: boolean };
type Image = { mediaType: 'image/jpeg'; data: string; url: string };

const fields = { listingUrl: '', title: '', description: '', city: 'Casablanca', cityOther: '', areaId: '', areaOther: '', type: 'apartment', bedrooms: '2', nightlyPrice: '', bookedNights: '', instantBook: '', cancellation: '', minNights: '', calendarMonths: '', rating: '', reviews: '', fullName: '', phone: '', email: '' };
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
  const [step, setStep] = useState(followUp ? 2 : 1);
  const [stage, setStage] = useState<AuditStage | null>(null);
  const [uploading, setUploading] = useState(false);
  const [failedLink, setFailedLink] = useState('');
  const busy = stage !== null;
  const heading = useRef<HTMLHeadingElement>(null);
  const label = useTranslations('listingAudit.landing');
  const [result, setResult] = useState<Result | null>(null);
  const [areaOpen, setAreaOpen] = useState(false);
  const airbnb = readableLink(values.listingUrl.trim()) && failedLink !== values.listingUrl;
  const areaSuggestions = useMemo(() => (values.areaId ? [] : searchAreas(values.areaOther)), [values.areaId, values.areaOther]);
  const submissionKey = useRef('');
  const token = useRef('');
  const honeypot = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (result) { trackMetaEvent('Lead', { content_name: 'listing-audit' }); resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [result]);
  const onToken = useCallback((value: string) => { token.current = value; }, []);

  // Efface le message d'un champ dès qu'il est corrigé, sans redéplacer le focus.
  const clearErrors = (...names: string[]) => setErrors(current => {
    if (!names.some(name => name in current)) return current;
    const next = { ...current };
    for (const name of names) delete next[name];
    if (!Object.keys(next).length) setError('');
    return next;
  });
  const set = (name: keyof Fields) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { const value = event.target.value; clearErrors(name); setValues(current => ({ ...current, [name]: value })); };
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useRef(false);
  useEffect(() => {
    if (!focusErrors.current || !Object.keys(errors).length) return;
    focusErrors.current = false;
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!field) return;
    const details = field.closest('details');
    if (details) details.open = true;
    field.focus({ preventScroll: true });
    (field.closest('label') ?? (field.id === 'la-images' ? field.nextElementSibling : field))?.scrollIntoView({ block: 'center' });
  }, [errors]);
  function navigate(next: number) {
    setStep(next);
    setError('');
    setErrors({});
    requestAnimationFrame(() => {
      const current = next === 1 ? formRef.current?.querySelector<HTMLElement>('#la-url') : heading.current;
      current?.focus({ preventScroll: true });
      formRef.current?.scrollIntoView({ block: 'start' });
    });
  }
  function showErrors(fields: Record<string, string>) {
    if (!followUp) {
      if (fields.listingUrl) setStep(1);
      else if (Object.keys(fields).some(key => !['fullName','phone','email','consent'].includes(key))) setStep(2);
    }
    focusErrors.current = true;
    setErrors(fields);
    setError(t('errors.form'));
  }
  const message = (code: string) => (['required', 'url', 'phone', 'email', 'consent', 'images', 'tooLong', 'readFailed'].includes(code) ? t(`errors.${code}`) : t('errors.invalid'));
  const fieldError = (name: string) => errors[name] ? <p className={styles.error} id={`${name}-error`}>{message(errors[name])}</p> : null;
  const aria = (name: string) => ({ 'aria-invalid': Boolean(errors[name]), 'aria-describedby': errors[name] ? `${name}-error` : undefined });

  async function addImages(files: FileList | null) {
    if (!files) return;
    setError('');
    clearErrors('images');
    setUploading(true);
    const room = MAX_IMAGES - images.length;
    const added: Image[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      try { added.push(await compress(file)); } catch { setError(t('errors.imageRead')); }
    }
    setImages(current => [...current, ...added].slice(0, MAX_IMAGES));
    setUploading(false);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !ready || uploading) return;
    if (step === 1) {
      const url = listingAuditSchema.shape.listingUrl.safeParse(values.listingUrl);
      if (!url.success) { focusErrors.current = true; setErrors({ listingUrl: 'url' }); return; }
      navigate(2);
      return;
    }
    submissionKey.current ||= crypto.randomUUID();
    setError('');
    const payload = { ...values, ...(followUp ? { followUp: { id: followUp.id, key: followUp.key } } : {}), images: images.map(({ mediaType, data }) => ({ mediaType, data })), consent, locale, submissionKey: submissionKey.current, honeypot: honeypot.current?.value ?? '', turnstileToken: token.current || undefined };
    const parsed = (followUp ? followUpSchema : listingAuditSchema).safeParse(payload);
    const issues: Record<string, string> = parsed.success ? {} : Object.fromEntries(
      parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])
    );
    if (!followUp && step === 2) {
      // Keep the shared validation rules, leaving contact details for the last screen.
      for (const key of ['fullName', 'phone', 'email', 'consent']) delete issues[key];
    }
    if (failedLink && values.listingUrl === failedLink) {
      if (values.title.trim().length < 3) issues.title = 'required';
      if (!images.length) issues.images = 'readFailed';
    }
    if (Object.keys(issues).length) { showErrors(issues); return; }
    if (!followUp && step === 2) { navigate(3); return; }
    setErrors({});
    setStage('reading');
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'start' }));
    try {
      const response = await auditResponse(await fetch('/api/listing-audit', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: progressFormat }, body: JSON.stringify(payload),
      }), setStage);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (body.error === 'followUp') setError(t('followUnavailable'));
        else if (response.status === 422 && body.fields) {
          if (body.read === 'failed') setFailedLink(values.listingUrl);
          showErrors(body.fields);
        }
        else setError(t(`errors.${response.status === 429 ? 'rate' : body.error === 'verification' ? 'verification' : 'unavailable'}`));
        return;
      }
      if (followUp) {
        window.history.scrollRestoration = 'manual';
        window.location.reload();
        return;
      }
      setResult({ order: body.order, preview: body.preview, manual: body.manual });
    } catch { setError(t('errors.unavailable')); } finally { setStage(null); }
  }

  if (result) return <div ref={resultRef} className={ui.flow}><AuditOrder locale={locale} result={result} payment={payment}/></div>;

  if (step === 1) return <>
    <form ref={formRef} onSubmit={submit} className={ui.start} noValidate>
      <LandingHero>
        <div className={ui.entry}>
          <label htmlFor="la-url">{t('fields.listingUrl')}</label>
          <div><Link2 size={20} aria-hidden="true"/>
            <input id="la-url" type="url" inputMode="url" autoComplete="url" dir="auto" placeholder={label('paste')}
              value={values.listingUrl} onChange={set('listingUrl')} {...aria('listingUrl')}/>
          </div>
          {fieldError('listingUrl')}
          <button className={ui.primary} type="submit" disabled={!ready}>{label('start')}<ArrowRight size={20}/></button>
          <p>{t('fields.listingUrlHint')}</p>
        </div>
      </LandingHero>
    </form>
    <LandingDetails start={() => navigate(1)}/>
  </>;

  return <form ref={formRef} className={ui.flow} onSubmit={submit} noValidate>
    {stage && <AuditProgress stage={stage}/>}
    <div hidden={busy}>
    {!followUp && <header className={ui.stepHead}>
      <button type="button" onClick={() => navigate(step - 1)} disabled={uploading}><ArrowLeft size={18}/>{label('back')}</button>
      <span>{label('stage', { step })}</span>
      <h1 tabIndex={-1} ref={heading}>{step === 2 ? label('property') : label('contacts')}</h1>
      <div><i style={{ width: (100 * step / 3) + '%' }}/></div>
    </header>}
    {step === 2 && <>
    {followUp && <div className={styles.card}><label htmlFor="la-url">{t('fields.listingUrl')}</label>
      <input id="la-url" type="url" value={values.listingUrl} readOnly/></div>}
    <details key={airbnb ? 'auto' : 'manual'} className={`${styles.card} ${styles.extras}`} open={!airbnb && Boolean(values.listingUrl) || !!(errors.images || errors.title || errors.description)}>
      <summary>{label('details')}{airbnb && <span> {t('fields.optional')}</span>}</summary><p className={styles.help}>{label('a1')}</p>
      <div className={styles.grid}>
        <div className={`${styles.field} ${styles.full}`}><label htmlFor="la-title">{t('fields.title')}{airbnb && <> <span className={styles.optional}>{t('fields.airbnbOptional')}</span></>}</label><input id="la-title" value={values.title} onChange={set('title')} maxLength={200} {...aria('title')}/>{fieldError('title')}</div>
        <div className={`${styles.field} ${styles.full}`}><label htmlFor="la-description">{t('fields.description')} <span className={styles.optional}>{t('fields.optional')}</span></label><textarea id="la-description" value={values.description} onChange={set('description')} maxLength={8000} {...aria('description')}/>{fieldError('description')}</div>
        <div className={`${styles.field} ${styles.full}`}>
          <span className={styles.label}>{t('fields.images')}{airbnb && <> <span className={styles.optional}>{t('fields.airbnbOptional')}</span></>}</span>
          <p className={styles.hint} style={{ marginTop: 0, marginBottom: 10 }}>{t('guideIntro')}</p>
          <ol className={styles.guide}>{(t.raw('guide') as { title: string; where: string }[]).map((step, index) => <li key={index} data-done={images.length > index || undefined}><span className={styles.guideNumber}>{images.length > index ? '✓' : index + 1}</span><span><strong>{step.title}</strong><small>{step.where}</small></span></li>)}</ol>
          <input id="la-images" className={styles.fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading || images.length >= MAX_IMAGES} onChange={event => { void addImages(event.target.files); event.target.value = ''; }} {...aria('images')}/>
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
      {followUp && <h2>{label('property')}</h2>}
      <fieldset disabled={Boolean(followUp)} className={styles.grid} style={{ marginTop: 14, padding: 0, border: 0, minWidth: 0 }}>
        <div className={styles.field}><label htmlFor="la-city">{t('fields.city')}</label><select id="la-city" value={values.city} onChange={event => { const city = event.target.value; clearErrors('city', 'areaId', 'areaOther', 'cityOther'); setValues(current => ({ ...current, city, areaId: '', areaOther: '' })); }}>{estimatorCities.map(city => <option key={city} value={city}>{city}</option>)}<option value="other">{t('fields.otherCity')}</option></select></div>
        {values.city === 'Casablanca' && <div className={styles.field}>
          <label htmlFor="la-area">{t('fields.area')}</label>
          <div className={styles.areaBox}><input id="la-area" role="combobox" aria-autocomplete="list" aria-expanded={areaOpen} aria-controls="la-area-list" autoComplete="off" placeholder={t('fields.areaPlaceholder')} value={values.areaOther} maxLength={80}
            onFocus={() => setAreaOpen(true)} onBlur={() => setTimeout(() => setAreaOpen(false), 150)} onKeyDown={event => { if (event.key === 'Escape') setAreaOpen(false); }}
            onChange={event => { const text = event.target.value; setAreaOpen(true); if (text.trim()) clearErrors('areaId', 'areaOther'); setValues(current => ({ ...current, areaOther: text, areaId: areaFromName(text)?.id ?? '' })); }} {...aria('areaId')}/>
          {areaOpen && areaSuggestions.length > 0 && <ul id="la-area-list" role="listbox" className={styles.suggestions}>{areaSuggestions.map(area => <li key={area.id} role="option" aria-selected={values.areaId === area.id}><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { clearErrors('areaId', 'areaOther'); setValues(current => ({ ...current, areaId: area.id, areaOther: area.name })); setAreaOpen(false); }}>{area.name}</button></li>)}</ul>}</div>
          <p className={styles.hint}>{values.areaId || studyZoneFor('', values.areaOther) ? t('fields.areaKnown') : values.areaOther.trim().length >= 2 ? t('fields.areaUnknownData') : t('fields.areaHelp')}</p>{fieldError('areaId')}
        </div>}
        {values.city === 'other' && <div className={styles.field}><label htmlFor="la-city-other">{t('fields.cityOther')}</label><input id="la-city-other" value={values.cityOther} onChange={set('cityOther')} maxLength={80} {...aria('cityOther')}/>{fieldError('cityOther')}</div>}
        <div className={styles.field}><label htmlFor="la-type">{t('fields.type')}</label><select id="la-type" value={values.type} onChange={set('type')}>{listingTypes.map(type => <option key={type} value={type}>{t(`types.${type}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-bedrooms">{t('fields.bedrooms')}</label><select id="la-bedrooms" value={values.bedrooms} onChange={set('bedrooms')}><option value="0">{t('fields.studio')}</option>{[1, 2, 3, 4, 5, 6].map(count => <option key={count} value={count}>{count}</option>)}</select></div>
      </fieldset>
      <div className={styles.grid} style={{ marginTop: 16 }}>
        <div className={styles.field}><label htmlFor="la-price">{t('fields.nightlyPrice')} <span className={styles.optional}>{t('fields.optional')}</span></label><input id="la-price" type="number" inputMode="numeric" min={1} value={values.nightlyPrice} onChange={set('nightlyPrice')} {...aria('nightlyPrice')}/>{fieldError('nightlyPrice')}</div>
        <div className={styles.field}><label htmlFor="la-nights">{t('fields.bookedNights')} <span className={styles.optional}>{t('fields.optional')}</span></label><input id="la-nights" type="number" inputMode="numeric" min={0} max={30} step={1} value={values.bookedNights} onChange={set('bookedNights')} {...aria('bookedNights')}/>{fieldError('bookedNights')}</div>
      </div>
      <details className={styles.more} open={followUp ? true : undefined}>
        <summary>{label('settings')} {t('fields.optional')}</summary>
      <p className={styles.help} style={{ marginTop: 12 }}>{t('settingsHelp')}</p>
      <div className={styles.grid}>
        <div className={styles.field}><label htmlFor="la-instant">{t('fields.instantBook')}</label><select id="la-instant" value={values.instantBook} onChange={set('instantBook')}><option value="">{t('fields.notSure')}</option><option value="yes">{t('fields.instantYes')}</option><option value="no">{t('fields.instantNo')}</option></select></div>
        <div className={styles.field}><label htmlFor="la-cancellation">{t('fields.cancellation')}</label><select id="la-cancellation" value={values.cancellation} onChange={set('cancellation')}><option value="">{t('fields.notSure')}</option>{(['flexible', 'moderate', 'strict'] as const).map(value => <option key={value} value={value}>{t(`fields.cancellation_${value}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-min-nights">{t('fields.minNights')}</label><select id="la-min-nights" value={values.minNights} onChange={set('minNights')}><option value="">{t('fields.notSure')}</option>{(['1', '2', '3'] as const).map(value => <option key={value} value={value}>{t(`fields.minNights_${value}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-calendar">{t('fields.calendarMonths')}</label><select id="la-calendar" value={values.calendarMonths} onChange={set('calendarMonths')}><option value="">{t('fields.notSure')}</option>{(['1', '3', '6', '12'] as const).map(value => <option key={value} value={value}>{t(`fields.calendarMonths_${value}`)}</option>)}</select></div>
      </div>
      </details>
      <details className={styles.more} open={Boolean(errors.rating || errors.reviews) || undefined}>
        <summary>{t('moreDetails')}</summary>
        <div className={styles.grid} style={{ marginTop: 14 }}>
          <div className={styles.field}><label htmlFor="la-rating">{t('fields.rating')}</label><input id="la-rating" type="number" inputMode="decimal" min={0} max={5} step="0.01" value={values.rating} onChange={set('rating')} {...aria('rating')}/>{fieldError('rating')}</div>
          <div className={styles.field}><label htmlFor="la-reviews">{t('fields.reviews')}</label><input id="la-reviews" type="number" inputMode="numeric" min={0} value={values.reviews} onChange={set('reviews')} {...aria('reviews')}/>{fieldError('reviews')}</div>
        </div>
      </details>
    </section>
    {!followUp && <button className={ui.primary} type="submit" disabled={uploading}>{uploading ? label('upload') : label('next')}<ArrowRight size={18}/></button>}
    </>}
    {(step === 3 || followUp) && <section className={styles.card}>
      {!followUp && <p className={styles.help}>{t('contactHelp')}</p>}
      <div className={styles.grid}>
        {!followUp && <><div className={styles.field}><label htmlFor="la-name">{t('fields.fullName')}</label><input id="la-name" autoComplete="name" value={values.fullName} onChange={set('fullName')} {...aria('fullName')}/>{fieldError('fullName')}</div>
        <div className={styles.field}><label htmlFor="la-phone">{t('fields.phone')}</label><input id="la-phone" type="tel" autoComplete="tel" placeholder="+212 6…" value={values.phone} onChange={set('phone')} {...aria('phone')}/>{fieldError('phone')}</div>
        <div className={`${styles.field} ${styles.full}`}><label htmlFor="la-email">{t('fields.email')} <span className={styles.optional}>{t('fields.optional')}</span></label><input id="la-email" type="email" autoComplete="email" value={values.email} onChange={set('email')} {...aria('email')}/>{fieldError('email')}</div></>}
        <label className={`${styles.consent} ${styles.full}`}><input type="checkbox" {...aria('consent')} checked={consent} onChange={event => { if (event.target.checked) clearErrors('consent'); setConsent(event.target.checked); }}/>{followUp ? t('followConsent') : t('fields.consent')}</label>{fieldError('consent')}
        <input ref={honeypot} className="honeypot" tabIndex={-1} autoComplete="off" aria-hidden="true" name="company"/>
        <Turnstile onToken={onToken}/>
      </div>
      <button className={ui.primary} type="submit" disabled={!ready || busy || uploading}>{busy ? <><LoaderCircle className="spinner" size={18}/>{t('analysing')}</> : <>{followUp ? t('followSubmit') : t('submit')}<ArrowRight size={18}/></>}</button>
      <p className={styles.hint} style={{ textAlign: 'center', marginTop: 10 }}>{followUp ? t('followNote') : t('submitNote')}</p>
    </section>}
    {error && <p className={styles.alert} role="alert">{error}</p>}
    </div>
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
        <div className={styles.result}>
          <div className={styles.gauge} dir="ltr" style={{ '--score': preview.score ?? 0 } as React.CSSProperties}><div><strong>{preview.score ?? '—'}</strong><span>{t('outOf')}</span></div></div>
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
          {preview.gain && preview.gain.high > 0 && <div><dt>{t('gainLabel')}</dt><dd><b>{t('gainValue', { low: number(preview.gain.low), high: number(preview.gain.high) })}</b></dd></div>}
        </dl>
        {preview.gain && preview.gain.high > 0 && <p className={styles.hint}>{t('gainNote')}</p>}
        {preview.topFix && <div className={styles.free}><strong>{t('topFix')} · {t(`criteria.${preview.fixIds[0]}`)}</strong><p>{preview.topFix.fix}</p></div>}
        {preview.fixIds.length > 1 && <div className={styles.lockedList}><strong>{t('lockedTitle')}</strong>
          <ul>{preview.fixIds.slice(1).map((id, index) => <li key={id}><Lock size={15} aria-hidden="true"/><span>{t(`criteria.${id}`)}</span><b dir="ltr">+{preview.fixGains[index + 1].toLocaleString('fr-FR', { maximumFractionDigits: 1 })} pts</b></li>)}</ul>
          <p className={styles.hint}>{t('includes')}</p>
          <a className={ui.primary} href="#audit-order">{t('orderTitle')} · {t('amountValue', { amount: order.amount })}<ArrowRight size={18}/></a>
        </div>}
        {preview.revenue && <details className={styles.more}><summary>{t('landing.q2')}</summary>
          <p className={styles.hint}>{preview.revenue.low === preview.revenue.high ? t('singleRevenue', { value: number(preview.revenue.low) }) : t('revenue', { low: number(preview.revenue.low), high: number(preview.revenue.high) })}</p>
          {preview.rates && preview.base && <p className={styles.hint}>{preview.rates.low === preview.rates.high
            ? t('singleRate', { price: preview.base, rate: preview.rates.low })
            : t('assumptions', { price: preview.base, low: preview.rates.low, high: preview.rates.high })}</p>}
          {preview.comparison && <p className={styles.hint}>{t('marketReference', preview.comparison)}</p>}
          <div className={ui.confidence} data-level={preview.confidence}>
            <strong>{t('landing.' + preview.confidence)}</strong>
            <span>{t('landing.' + preview.confidence + 'Help')}</span>
          </div>
        </details>}
        {preview.unknownLabels.length > 0 && <p className={styles.hint} style={{ marginTop: 14 }}>{t('unknownHint', { items: preview.unknownIds.map(id => t(`criteria.${id}`)).join(', ') })}</p>}
      </> : <><h2>{t('manualTitle')}</h2><p className={styles.help} style={{ marginBottom: 0 }}>{t('manualText')}</p></>}
    </section>
    {preview && <Offer/>}
    <OrderCard order={order} payment={payment} whatsapp={whatsapp} link={link}/>
  </div>;
}

export function OrderCard({ order, payment, whatsapp, link }: { order: Order | Omit<Order, 'key' | 'id'>; payment: PaymentDetails; whatsapp: string; link?: string }) {
  const t = useTranslations('listingAudit');
  return <section id="audit-order" className={`${styles.card} ${styles.order}`}>
    <h2>{t('orderTitle')}</h2><p className={styles.help}>{t('deducted')}</p>
    <div className={styles.orderLine}><span>{t('orderNumber')}</span><strong>{order.number}</strong></div>
    <div className={styles.orderLine}><span>{t('amount')}</span><strong>{t('amountValue', { amount: order.amount })}</strong></div>
    {payment ? <>
      <div className={styles.orderLine}><span>{t('beneficiary')}</span><strong>{payment.beneficiary}</strong></div>
      {payment.bank && <div className={styles.orderLine}><span>{t('bank')}</span><strong>{payment.bank}</strong></div>}
      <div className={styles.orderLine}><span>{t('rib')}</span><strong><bdi>{payment.rib}</bdi></strong></div>
      <div className={styles.orderLine}><span>{t('transferReference')}</span><strong>{order.number}</strong></div>
    </> : <p className={styles.help} style={{ marginTop: 10 }}>{t('ribMissing')}</p>}
    <div className={styles.buttons}>{payment && <CopyDetails text={t('copyText', { beneficiary: payment.beneficiary, rib: payment.rib, order: order.number, amount: order.amount })} label={t('copyRib')} done={t('copied')}/>}<a className="button" href={payment ? whatsapp : `${site.whatsapp}?text=${encodeURIComponent(t('askRibMessage', { amount: order.amount, order: order.number }))}`} target="_blank" rel="noopener noreferrer"><WhatsAppIcon width={16} height={16}/>{payment ? t('payWhatsapp') : t('askRib')}</a>{link && <a className="button button-outline" href={link}>{t('auditLink')}<ArrowRight size={15}/></a>}</div>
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
