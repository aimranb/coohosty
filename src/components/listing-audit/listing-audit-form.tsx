'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight, Link2, ImagePlus, LoaderCircle, Star, X } from 'lucide-react';
import { trackAdEvent } from '@/components/analytics/meta-pixel';
import { Turnstile } from '@/components/forms/turnstile';
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon';
import { numberLocale } from '@/lib/number-locale';
import { site, type Locale } from '@/config/site';
import { savedOrigin } from '@/lib/ad-origin';
import { estimatorCities } from '@/lib/estimator';
import { areaFromName } from '@/config/casablanca-areas';
import { correctedPlace, frenchPlace, placeLabel, searchPlaces, type Position } from '@/config/casablanca-places';
import { studyZoneFor } from '@/config/casablanca-study';
import { cleanListingUrl, followUpSchema, listingAuditSchema, listingTypes, notListing, readableLink, MAX_IMAGES, MAX_IMAGE_CHARS } from '@/lib/listing-audit';
import { auditResponse, progressFormat, type AuditStage, type ProgressOrder } from '@/lib/listing-progress';
import { saveScore } from '@/lib/saved-score';
import { AuditProgress, LandingDetails, LandingHero } from './audit-landing';
import { AuditOrder, sendAudit, type PaymentDetails, type Result } from './listing-result';
import { ResumeScore } from './resume-score';
import { WaitingQuestions, waitingQuestions, type AnswerName, type Answers } from './waiting-questions';
import ui from './audit-landing.module.css';
import styles from './listing-audit.module.css';

/** Ce que le site a lu sur l'annonce, montré au propriétaire avant l'analyse. */
type Found = { title: string; cover: string | null; photos: number; rating: number | null; reviews: number | null; position: Position | null; arrival: boolean };
type Image = { mediaType: 'image/jpeg'; data: string; url: string };

const fields = { listingUrl: '', title: '', description: '', city: 'Casablanca', cityOther: '', areaId: '', areaOther: '', type: 'apartment', bedrooms: '2', nightlyPrice: '', bookedNights: '', instantBook: '', cancellation: '', minNights: '', calendarMonths: '', selfCheckin: '', rating: '', reviews: '' };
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

/** La connexion a coupé pendant l'analyse (téléphone en veille) : le serveur la termine, on va chercher le résultat. */
async function recoverResult(order: ProgressOrder): Promise<Result | null> {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const { status, body } = await sendAudit('result', { id: order.id, key: order.key });
      if (body.state === 'ready') return { order, preview: body.preview ?? null, teaser: body.teaser ?? null, manual: !body.preview && !body.teaser, unlocked: body.unlocked };
      if (status === 404 || status === 400 || body.state === 'failed') return null;
    } catch { /* encore hors ligne : on réessaie */ }
    await new Promise(resolve => setTimeout(resolve, 4000));
  }
  return null;
}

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
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [daily, setDaily] = useState(false);
  // Questions posées pendant l'analyse : les réponses entrent dans la note avant son affichage.
  const [questions, setQuestions] = useState<AnswerName[]>([]);
  const [waiting, setWaiting] = useState<Result | null>(null);
  const replies = useRef<{ answers: Answers; seen: AnswerName[] } | null>(null);
  const arrived = useRef<Result | null>(null);
  const [finishing, setFinishing] = useState(false), [thanks, setThanks] = useState(false);
  const busy = stage !== null;
  const heading = useRef<HTMLHeadingElement>(null);
  const label = useTranslations('listingAudit.landing');
  const [result, setResult] = useState<Result | null>(null);
  const [areaOpen, setAreaOpen] = useState(false);
  const airbnb = readableLink(cleanListingUrl(values.listingUrl)) && failedLink !== values.listingUrl;
  const [located, setLocated] = useState('');
  const areaSuggestions = useMemo(() => (values.areaId ? [] : searchPlaces(values.areaOther)), [values.areaId, values.areaOther]);
  // Quartier écrit loin de la position publiée par Airbnb : le serveur prendra celui de la carte, on le dit avant.
  const mapPlace = values.city === 'Casablanca' ? correctedPlace(values.areaOther, found?.position) : null;
  const submissionKey = useRef('');
  const leadSent = useRef(false);
  const token = useRef('');
  const honeypot = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (result) { if (result.preview) trackAdEvent('ViewContent', { content_name: 'Coohosty Score' }); resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [result]);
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
      setStep(fields.listingUrl ? 1 : 2);
    }
    focusErrors.current = true;
    setErrors(fields);
    setError(t('errors.form'));
  }
  const message = (code: string) => (['required', 'url', 'phone', 'email', 'consent', 'images', 'tooLong', 'readFailed', 'notListing'].includes(code) ? t(`errors.${code}`) : t('errors.invalid'));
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

  // Lit l'annonce dès le lien collé : le propriétaire la reconnaît et n'a plus à donner la taille du logement.
  async function readLink(url: string) {
    setValues(current => ({ ...current, listingUrl: url }));
    setFound(null);
    if (!readableLink(url)) { navigate(2); return; }
    setChecking(true);
    try {
      const response = await fetch('/api/listing-audit/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listingUrl: url }) });
      const body = await response.json().catch(() => ({}));
      if (response.ok) {
        const { listing } = body as { url: string; listing: Found & { area: { id: string; name: string; located: boolean } | null; city: { city: string; cityOther: string } | null; type: string; bedrooms: number | null } };
        setFound(listing);
        const place = listing.area ? placeLabel(listing.area.name, locale) : '';
        setLocated(listing.area?.located ? place : '');
        setValues(current => ({ ...current, listingUrl: body.url, type: listing.type, bedrooms: listing.bedrooms === null ? current.bedrooms : String(listing.bedrooms), ...(listing.city ? listing.city : {}), ...(listing.city && listing.city.city !== 'Casablanca' ? { areaId: '', areaOther: '' } : listing.area ? { areaId: listing.area.id, areaOther: place } : {}) }));
      } else if (body.error === 'read') {
        setFailedLink(url);
        navigate(2);
        setErrors({ images: 'readFailed' });
        return;
      }
    } catch { /* la lecture sera retentée au moment de l'analyse */ } finally { setChecking(false); }
    navigate(2);
  }

  /** Une seule note : l'analyse et les réponses doivent être arrivées toutes les deux. */
  async function finish() {
    const next = arrived.current, reply = replies.current;
    if (!next || !reply) return;
    arrived.current = null;
    setFinishing(true);
    let { preview, teaser } = next, seen: AnswerName[] | undefined = reply.seen;
    if ((preview || teaser) && Object.values(reply.answers).some(Boolean)) {
      const completed = await sendAudit('complete', { id: next.order.id, key: next.order.key, ...reply.answers }).then(({ body }) => body.preview || body.teaser ? body : null, () => null);
      // Réponses non enregistrées : les questions reviennent sous la note.
      if (completed) { preview = completed.preview ?? null; teaser = completed.teaser ?? null; } else seen = undefined;
    }
    saveScore({ id: next.order.id, key: next.order.key, title: found?.title || values.title, score: preview?.score ?? null });
    setResult({ ...next, preview, teaser, seen });
    setStage(null); setWaiting(null); setFinishing(false);
  }
  function answered(answers: Answers, seen: AnswerName[]) {
    if (replies.current) return;
    replies.current = { answers, seen };
    setQuestions([]); setThanks(seen.length > 0);
    void finish();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !ready || uploading || checking) return;
    if (step === 1) {
      const url = listingAuditSchema.shape.listingUrl.safeParse(values.listingUrl);
      if (!url.success) { focusErrors.current = true; setErrors({ listingUrl: 'url' }); return; }
      if (notListing(url.data)) { focusErrors.current = true; setErrors({ listingUrl: 'notListing' }); return; }
      // Lead publicitaire : un lien d'annonce valide est envoyé. Une seule fois par visite de la page, et sans le lien lui-même.
      if (!leadSent.current) { leadSent.current = true; trackAdEvent('Lead', { content_name: 'Coohosty Score' }); }
      await readLink(url.data);
      return;
    }
    submissionKey.current ||= crypto.randomUUID();
    setError('');
    const payload = { ...values, areaOther: frenchPlace(values.areaOther), ...(followUp ? { followUp: { id: followUp.id, key: followUp.key } } : {}), images: images.map(({ mediaType, data }) => ({ mediaType, data })), consent, locale, origin: followUp ? '' : savedOrigin(), submissionKey: submissionKey.current, honeypot: honeypot.current?.value ?? '', turnstileToken: token.current || undefined };
    const parsed = (followUp ? followUpSchema : listingAuditSchema).safeParse(payload);
    const issues: Record<string, string> = parsed.success ? {} : Object.fromEntries(
      parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])
    );
    if (failedLink && values.listingUrl === failedLink) {
      if (values.title.trim().length < 3) issues.title = 'required';
      if (!images.length) issues.images = 'readFailed';
    }
    if (Object.keys(issues).length) { showErrors(issues); return; }
    setErrors({});
    setDaily(false);
    setStage('reading');
    const ask = followUp ? [] : waitingQuestions({ arrival: Boolean(found?.arrival), nightlyPrice: values.nightlyPrice, bookedNights: values.bookedNights, priced: values.city === 'Casablanca' });
    setQuestions(ask); setWaiting(null); setThanks(false);
    replies.current = ask.length ? null : { answers: {}, seen: [] };
    arrived.current = null;
    let order: ProgressOrder | null = null, delivered = false;
    const deliver = (next: Result) => { delivered = true; arrived.current = next; setWaiting(next); void finish(); };
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'start' }));
    try {
      const response = await auditResponse(await fetch('/api/listing-audit', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: progressFormat }, body: JSON.stringify(payload),
      }), setStage, next => { order = next; saveScore({ id: next.id, key: next.key, title: found?.title || values.title, score: null }); });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (body.error === 'followUp') setError(t('followUnavailable'));
        else if (response.status === 422 && body.fields) {
          if (body.read === 'failed') { setFailedLink(values.listingUrl); setFound(null); }
          showErrors(body.fields);
        }
        else if (body.error === 'daily') setDaily(true);
        else setError(t(`errors.${response.status === 429 ? 'rate' : body.error === 'verification' ? 'verification' : 'unavailable'}`));
        return;
      }
      if (followUp) {
        window.history.scrollRestoration = 'manual';
        window.location.reload();
        return;
      }
      deliver({ order: body.order, preview: body.preview, teaser: body.teaser, manual: body.manual, unlocked: body.unlocked });
    } catch {
      const recovered = order ? await recoverResult(order) : null;
      if (recovered) deliver(recovered); else setError(t('errors.unavailable'));
    } finally { if (!delivered) { setStage(null); setQuestions([]); } }
  }

  if (result) return <div ref={resultRef} className={ui.flow}><AuditOrder locale={locale} result={result} payment={payment}/></div>;

  if (step === 1) return <>
    <form ref={formRef} onSubmit={submit} className={ui.start} noValidate>
      <LandingHero before={<ResumeScore locale={locale}/>}>
        <div className={ui.entry}>
          <label htmlFor="la-url">{t('fields.listingUrl')}</label>
          <div><Link2 size={20} aria-hidden="true"/>
            <input id="la-url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} dir="auto" placeholder={label('paste')}
              value={values.listingUrl} onChange={set('listingUrl')} {...aria('listingUrl')}/>
          </div>
          {fieldError('listingUrl')}
          <button className={ui.primary} type="submit" disabled={!ready || checking}>{checking ? <><LoaderCircle className="spinner" size={20}/>{t('flow.checking')}</> : <>{label('start')}<ArrowRight size={20}/></>}</button>
          <p>{t('fields.listingUrlHint')}</p>
        </div>
      </LandingHero>
    </form>
    <LandingDetails start={() => navigate(1)}/>
  </>;

  const cityField = <div className={styles.field}><label htmlFor="la-city">{t('fields.city')}</label><select id="la-city" value={values.city} onChange={event => { const city = event.target.value; clearErrors('city', 'areaId', 'areaOther', 'cityOther'); setValues(current => ({ ...current, city, areaId: '', areaOther: '' })); }}>{estimatorCities.map(city => <option key={city} value={city}>{placeLabel(city, locale)}</option>)}<option value="other">{t('fields.otherCity')}</option></select></div>;
  const areaField = values.city === 'Casablanca' && <div className={styles.field}>
          <label htmlFor="la-area">{t('fields.area')}</label>
          <div className={styles.areaBox}><input id="la-area" role="combobox" aria-autocomplete="list" aria-expanded={areaOpen} aria-controls="la-area-list" autoComplete="off" placeholder={t('fields.areaPlaceholder')} value={values.areaOther} maxLength={80}
            onFocus={() => setAreaOpen(true)} onBlur={() => setTimeout(() => setAreaOpen(false), 150)} onKeyDown={event => { if (event.key === 'Escape') setAreaOpen(false); }}
            onChange={event => { const text = event.target.value; setAreaOpen(true); if (text.trim()) clearErrors('areaId', 'areaOther'); setValues(current => ({ ...current, areaOther: text, areaId: areaFromName(text)?.id ?? '' })); }} {...aria('areaId')}/>
          {areaOpen && areaSuggestions.length > 0 && <ul id="la-area-list" role="listbox" className={styles.suggestions}>{areaSuggestions.map(place => <li key={place.name} role="option" aria-selected={false}><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { clearErrors('areaId', 'areaOther'); setValues(current => ({ ...current, areaId: areaFromName(place.name)?.id ?? '', areaOther: placeLabel(place.name, locale) })); setAreaOpen(false); }}>{placeLabel(place.name, locale)}</button></li>)}</ul>}</div>
          <p className={styles.hint} role="status">{mapPlace && values.areaOther.trim() ? t('fields.areaMap', { place: placeLabel(mapPlace.name, locale) }) : located && values.areaOther === located ? t(studyZoneFor(values.areaId, values.areaOther) ? 'fields.areaLocated' : 'fields.areaLocatedCity') : values.areaId || studyZoneFor('', values.areaOther) ? t('fields.areaKnown') : values.areaOther.trim().length >= 2 ? t('fields.areaUnknownData') : t('fields.areaHelp')}</p>{fieldError('areaId')}
        </div>;
  const sizeFields = <>
        {values.city === 'other' && <div className={styles.field}><label htmlFor="la-city-other">{t('fields.cityOther')}</label><input id="la-city-other" value={values.cityOther} onChange={set('cityOther')} maxLength={80} {...aria('cityOther')}/>{fieldError('cityOther')}</div>}
        <div className={styles.field}><label htmlFor="la-type">{t('fields.type')}</label><select id="la-type" value={values.type} onChange={set('type')}>{listingTypes.map(type => <option key={type} value={type}>{t(`types.${type}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-bedrooms">{t('fields.bedrooms')}</label><select id="la-bedrooms" value={values.bedrooms} onChange={set('bedrooms')}><option value="0">{t('fields.studio')}</option>{[1, 2, 3, 4, 5, 6].map(count => <option key={count} value={count}>{count}</option>)}</select></div>
  </>;

  return <form ref={formRef} className={ui.flow} onSubmit={submit} noValidate>
    {stage && (questions.length > 0
      ? <WaitingQuestions questions={questions} stage={stage} ready={waiting !== null} busy={finishing} onDone={answered}/>
      : <AuditProgress stage={waiting ? 'report' : stage} thanks={thanks}/>)}
    <div hidden={busy}>
    {!followUp && <header className={ui.stepHead}>
      <button type="button" onClick={() => navigate(step - 1)} disabled={uploading}><ArrowLeft size={18}/>{label('back')}</button>
      <span>{label('stage', { step })}</span>
      <h1 tabIndex={-1} ref={heading}>{found ? t('flow.found') : label('property')}</h1>
      <div><i style={{ width: '100%' }}/></div>
    </header>}
    {found && <div className={styles.found}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Photo du serveur d'Airbnb, non copiée sur le site. */}
      {found.cover && <img src={found.cover} alt="" referrerPolicy="no-referrer"/>}
      <div><strong dir="auto">{found.title}</strong><p>{t('flow.photosCount', { count: found.photos })}{found.rating ? <> · <Star size={13} aria-hidden="true"/> <bdi>{found.rating.toLocaleString(numberLocale(locale))}</bdi> ({found.reviews ?? 0})</> : null}</p></div>
    </div>}
    {followUp && <div className={styles.card}><label htmlFor="la-url">{t('fields.listingUrl')}</label>
      <input id="la-url" type="url" value={values.listingUrl} readOnly/></div>}
    {!found && <details key={airbnb ? 'auto' : 'manual'} className={`${styles.card} ${styles.extras}`} open={!airbnb && Boolean(values.listingUrl) || !!(errors.images || errors.title || errors.description)}>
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
    </details>}
    <section className={styles.card}>
      {followUp && <h2>{label('property')}</h2>}
      <fieldset disabled={Boolean(followUp)} className={styles.grid} style={{ marginTop: 14, padding: 0, border: 0, minWidth: 0 }}>
        {found ? areaField : <>{cityField}{areaField}{sizeFields}</>}
      </fieldset>
      {/* L'annonce a été lue : ville, type et taille sont déjà remplis et restent modifiables. */}
      {found && <details className={styles.more} open={Boolean(errors.cityOther) || values.city !== 'Casablanca' || undefined}>
        <summary>{values.city === 'other' ? values.cityOther || t('fields.otherCity') : placeLabel(values.city, locale)} · {t(`types.${values.type}`)}{values.type === 'studio' && values.bedrooms === '0' ? '' : ` · ${t('flow.rooms', { count: Number(values.bedrooms) })}`} <u>{t('flow.edit')}</u></summary>
        <div className={styles.grid} style={{ marginTop: 14 }}>{cityField}{sizeFields}</div>
      </details>}
      <div className={styles.grid} style={{ marginTop: 16 }}>
        <div className={styles.field}><label htmlFor="la-price">{t('fields.nightlyPrice')} <span className={styles.optional}>{t('fields.optional')}</span></label><input id="la-price" type="number" inputMode="numeric" min={1} value={values.nightlyPrice} onChange={set('nightlyPrice')} {...aria('nightlyPrice')}/>{fieldError('nightlyPrice')}</div>
        <div className={styles.field}><label htmlFor="la-nights">{t('fields.bookedNights')} <span className={styles.optional}>{t('fields.optional')}</span></label><input id="la-nights" type="number" inputMode="numeric" min={0} max={30} step={1} value={values.bookedNights} onChange={set('bookedNights')} {...aria('bookedNights')}/>{fieldError('bookedNights')}</div>
      </div>
      {followUp && <details className={styles.more} open>
        <summary>{label('settings')} {t('fields.optional')}</summary>
      <p className={styles.help} style={{ marginTop: 12 }}>{t('settingsHelp')}</p>
      <div className={styles.grid}>
        <div className={styles.field}><label htmlFor="la-instant">{t('fields.instantBook')}</label><select id="la-instant" value={values.instantBook} onChange={set('instantBook')}><option value="">{t('fields.notSure')}</option><option value="yes">{t('fields.instantYes')}</option><option value="no">{t('fields.instantNo')}</option></select></div>
        <div className={styles.field}><label htmlFor="la-cancellation">{t('fields.cancellation')}</label><select id="la-cancellation" value={values.cancellation} onChange={set('cancellation')}><option value="">{t('fields.notSure')}</option>{(['flexible', 'moderate', 'strict'] as const).map(value => <option key={value} value={value}>{t(`fields.cancellation_${value}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-min-nights">{t('fields.minNights')}</label><select id="la-min-nights" value={values.minNights} onChange={set('minNights')}><option value="">{t('fields.notSure')}</option>{(['1', '2', '3'] as const).map(value => <option key={value} value={value}>{t(`fields.minNights_${value}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-calendar">{t('fields.calendarMonths')}</label><select id="la-calendar" value={values.calendarMonths} onChange={set('calendarMonths')}><option value="">{t('fields.notSure')}</option>{(['1', '3', '6', '12'] as const).map(value => <option key={value} value={value}>{t(`fields.calendarMonths_${value}`)}</option>)}</select></div>
        <div className={styles.field}><label htmlFor="la-self">{t('flow.ask_selfCheckin')}</label><select id="la-self" value={values.selfCheckin} onChange={set('selfCheckin')}><option value="">{t('fields.notSure')}</option><option value="yes">{t('flow.yes')}</option><option value="no">{t('flow.no')}</option></select></div>
      </div>
      </details>}
      {!found && <details className={styles.more} open={Boolean(errors.rating || errors.reviews) || undefined}>
        <summary>{t('moreDetails')}</summary>
        <div className={styles.grid} style={{ marginTop: 14 }}>
          <div className={styles.field}><label htmlFor="la-rating">{t('fields.rating')}</label><input id="la-rating" type="number" inputMode="decimal" min={0} max={5} step="0.01" value={values.rating} onChange={set('rating')} {...aria('rating')}/>{fieldError('rating')}</div>
          <div className={styles.field}><label htmlFor="la-reviews">{t('fields.reviews')}</label><input id="la-reviews" type="number" inputMode="numeric" min={0} value={values.reviews} onChange={set('reviews')} {...aria('reviews')}/>{fieldError('reviews')}</div>
        </div>
      </details>}
    </section>
    <section className={followUp ? styles.card : undefined}>
      {followUp && <><label className={styles.consent}><input type="checkbox" {...aria('consent')} checked={consent} onChange={event => { if (event.target.checked) clearErrors('consent'); setConsent(event.target.checked); }}/>{t('followConsent')}</label>{fieldError('consent')}</>}
      <input ref={honeypot} className="honeypot" tabIndex={-1} autoComplete="off" aria-hidden="true" name="company"/>
      <Turnstile onToken={onToken}/>
      <button className={ui.primary} type="submit" disabled={!ready || busy || uploading}>{uploading ? label('upload') : followUp ? t('followSubmit') : t('submit')}<ArrowRight size={18}/></button>
      <p className={styles.hint} style={{ textAlign: 'center', marginTop: 10 }}>{followUp ? t('followNote') : t('flow.startNote')}</p>
    </section>
    {daily && <div className={styles.alert} role="alert">{t('flow.daily')} <a href={`${site.whatsapp}?text=${encodeURIComponent(t('flow.dailyMessage', { link: values.listingUrl }))}`} target="_blank" rel="noopener noreferrer"><WhatsAppIcon width={16} height={16}/>{t('flow.dailyLink')}</a></div>}
    {error && <p className={styles.alert} role="alert">{error}</p>}
    </div>
  </form>;
}
