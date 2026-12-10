'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { trackMetaEvent } from '@/components/analytics/meta-pixel';
import { useForm, type FieldError } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { ArrowRight, ArrowLeft, Check, House, LoaderCircle, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { site, type Locale } from '@/config/site';
import { cohostingCities, type CohostingCity } from '@/config/cohosting-cities';
import { estimateSchema, estimateSteps, estimateTypes, estimateBedrooms, estimateGoals, estimateDurations, estimateStarts, type EstimateInput, type EstimateData } from '@/validations/estimate';
import { Turnstile } from './turnstile';
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon';

type Benchmark = { lower: number; upper: number; currency: 'EUR'; listings: number; retrievedAt: string; provider: 'PriceLabs'; bedrooms: number };
type Result = { channel: 'email' | 'whatsapp'; data: EstimateData; benchmark?: Benchmark | null; delivery?: string };
const cities = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir', 'Fès', 'Meknès', 'Essaouira', 'Tétouan', 'Oujda', 'El Jadida', 'Kénitra', 'Mohammedia', 'Chefchaouen', 'Ifrane', 'Dakhla', 'Nador', 'Ouarzazate', 'Safi', 'Béni Mellal'];

type PropertyDetails = Pick<EstimateInput, 'type' | 'bedrooms' | 'city' | 'address' | 'plan'>;

export function EstimateBar({ locale, emailEnabled, completion = false, initialProperty, fixedCity }: { locale: Locale; emailEnabled: boolean; completion?: boolean; initialProperty?: PropertyDetails; fixedCity?: CohostingCity['name'] }) {
  const router = useRouter();
  const t = useTranslations('estimate');
  const validation = useTranslations('form.validation');
  const [step, setStep] = useState(initialProperty ? 1 : 0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  // A completed estimate request is a Lead for Meta ads.
  useEffect(() => {
    if (!result) return;
    trackMetaEvent('Lead', { content_name: 'estimate' });
    // Bring the confirmation into view (on mobile it was hidden under the sticky header).
    document.getElementById('estimate')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [result]);
  const heading = useRef<HTMLHeadingElement>(null);
  const locked = useRef(false);
  const previousPayload = useRef('');
  const form = useForm<EstimateInput, unknown, EstimateData>({ resolver: zodResolver(estimateSchema), mode: 'onSubmit', reValidateMode: 'onSubmit', defaultValues: { plan: 'COHOST', type: 'apartment', bedrooms: '2', city: fixedCity ?? '', address: '', fullName: '', email: '', phone: '', channel: emailEnabled ? 'email' : 'whatsapp', consent: false, locale, honeypot: '', submissionKey: '', ...initialProperty, ...(fixedCity ? { city: fixedCity } : {}) } });
  const { register, setValue, getValues, formState: { errors, isSubmitting } } = form;
  useEffect(() => {
    setValue('submissionKey', crypto.randomUUID());
    const syncPlan = () => {
      const plan = new URLSearchParams(window.location.search).get('plan');
      if (plan === 'AUDIT' || plan === 'OPTIMIZE' || plan === 'COHOST') setValue('plan', plan);
    };
    syncPlan();
    window.addEventListener('coohosty-plan-change', syncPlan);
    window.addEventListener('popstate', syncPlan);
    return () => {
      window.removeEventListener('coohosty-plan-change', syncPlan);
      window.removeEventListener('popstate', syncPlan);
    };
  }, [setValue]);
  useEffect(() => {
    if (fixedCity) return;
    const syncCity = (event: Event) => {
      const city = (event as CustomEvent<{ city: string }>).detail?.city;
      if (!cities.includes(city) || getValues('city') === city) return;
      setValue('city', city, { shouldValidate: true, shouldDirty: true });
      setValue('address', '', { shouldDirty: true });
    };
    window.addEventListener('coohosty-city-change', syncCity);
    return () => window.removeEventListener('coohosty-city-change', syncCity);
  }, [fixedCity, getValues, setValue]);
  const onToken = useCallback((token: string) => setValue('turnstileToken', token), [setValue]);

  function showStep(index: number) { setError(''); setStep(index); requestAnimationFrame(() => heading.current?.focus()); }
  async function next() {
    if (!await form.trigger(estimateSteps[step], { shouldFocus: true })) return;
    if (step === 0 && !completion) {
      const { type, bedrooms, city, address, plan } = form.getValues();
      try {
        sessionStorage.setItem(`coohosty-estimate-property-${locale}${fixedCity ? `-${cohostingCities.find(item => item.name === fixedCity)!.id}` : ""}`, JSON.stringify({ type, bedrooms, city, address, plan }));
      } catch { setError(t('error')); return; }
      const market = cohostingCities.find(city => city.name === fixedCity)?.id;
      router.push(`/${locale}/estimate${market ? `?market=${market}` : ''}`);
      return;
    }
    showStep(step + 1);
  }
  function fieldError(name: keyof EstimateInput) {
    const issue = errors[name] as FieldError | undefined;
    if (!issue) return null;
    const key = ['required', 'email', 'phone', 'consent', 'tooLong', 'invalid'].includes(issue.message || '') ? issue.message! : 'required';
    return <span className="estimate-field-error" id={`estimate-${name}-error`}>{validation(key)}</span>;
  }
  function select(name: 'type' | 'bedrooms' | 'objective' | 'duration' | 'ready', options: readonly string[], full = false) {
    return <label className={`estimate-field ${full ? 'estimate-full' : ''}`} htmlFor={`estimate-${name}`}><span>{t(`fields.${name}`)}</span><select id={`estimate-${name}`} {...register(name)} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `estimate-${name}-error` : undefined}><option value="" disabled>{t('select')}</option>{options.map(value => <option key={value} value={value}>{name === 'bedrooms' ? t('bedrooms', { count: Number(value) }) : t(`options.${value}`)}</option>)}</select>{fieldError(name)}</label>;
  }
  function input(name: 'city' | 'address' | 'fullName' | 'email' | 'phone', full = false) {
    const autoComplete = { city: 'address-level2', address: 'street-address', fullName: 'name', email: 'email', phone: 'tel' };
    return <label className={`estimate-field ${full ? 'estimate-full' : ''}`} htmlFor={`estimate-${name}`}><span>{t(`fields.${name}`)}</span><input id={`estimate-${name}`} {...register(name)} defaultValue={name === "city" ? fixedCity ?? initialProperty?.city : undefined} type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'} readOnly={name === 'city' && Boolean(fixedCity)} autoComplete={autoComplete[name]} maxLength={name === 'address' ? 300 : name === 'email' ? 254 : name === 'phone' ? 24 : 120} list={name === 'city' && !fixedCity ? 'estimate-morocco-cities' : undefined} placeholder={t(`placeholders.${name}`)} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `estimate-${name}-error` : undefined}/>{fieldError(name)}</label>;
  }
  function whatsappUrl(data: EstimateData, benchmark?: Benchmark | null) {
    // Short, readable labels grouped by topic (the form's long questions read badly in a chat message).
    const label = (key: string) => t(`whatsappLabels.${key}`);
    const line = (key: string, value: string) => `• ${label(key)} : ${value}`;
    const sections = [
      [`*${label('property')}*`, line('plan', data.plan), line('type', t(`options.${data.type}`)), line('bedrooms', data.bedrooms), line('city', `${data.city}, ${label('country')}`), line('address', data.address)],
      [`*${label('project')}*`, line('objective', t(`options.${data.objective}`)), line('duration', t(`options.${data.duration}`)), line('ready', t(`options.${data.ready}`))],
      [`*${label('contact')}*`, line('fullName', data.fullName), line('email', data.email), ...(data.phone ? [line('phone', data.phone)] : [])],
    ];
    const revenue = benchmark ? `\n\n${t('benchmark')} : ${money(benchmark.lower)} – ${money(benchmark.upper)} / ${t('month')} (PriceLabs)` : '';
    return `${site.whatsapp}?text=${encodeURIComponent(`${t('whatsappIntro')}\n\n${sections.map(section => section.join('\n')).join('\n\n')}${revenue}`)}`;
  }

  function money(value: number) { return new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : locale === 'fr' ? 'fr-MA' : 'en-GB', { numberingSystem:'latn',  style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value); }
  async function submit(data: EstimateData) {
    if (locked.current) return;
    locked.current = true; setError('');
    const { submissionKey: _key, turnstileToken: _token, ...stable } = data;
    void _key; void _token;
    const fingerprint = JSON.stringify(stable);
    if (previousPayload.current && previousPayload.current !== fingerprint) { data.submissionKey = crypto.randomUUID(); setValue('submissionKey', data.submissionKey); }
    previousPayload.current = fingerprint;
    try {
      const response = await fetch('/api/estimate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const body = await response.json();
      if (!response.ok) {
        if (data.channel === 'whatsapp') { setResult({ channel: 'whatsapp', data }); return; }
        if (body.fields) {
          for (const [name, message] of Object.entries(body.fields)) if (name in data) form.setError(name as keyof EstimateInput, { type: 'server', message: String(message) });
          const invalidStep = estimateSteps.findIndex(fields => fields.some(name => body.fields[name]));
          if (invalidStep >= 0) setStep(invalidStep);
        }
        setError(t(body.error === 'rate' ? 'rateError' : body.error === 'email_unavailable' ? 'emailUnavailable' : 'error')); return;
      }
      setResult({ channel: data.channel, data, benchmark: body.benchmark, delivery: body.delivery });
    } catch {
      if (data.channel === 'whatsapp') setResult({ channel: 'whatsapp', data });
      else setError(t('error'));
    } finally { locked.current = false; }
  }

  if (result) return <div id="estimate" className="estimate-bar estimate-result" role="region" aria-label={t('title')}>
    <div className="estimate-success-icon"><Check size={20}/></div><h2>{t(result.channel === 'whatsapp' ? 'whatsappReady' : 'success')}</h2><p role="status">{t(result.channel === 'whatsapp' ? 'whatsappReadyText' : result.delivery === 'sent' ? 'successText' : 'queuedText')}</p>
    {result.benchmark ? <div className="estimate-income"><span>{t('benchmark')}</span><strong>{t('incomeMessage', { bedrooms: result.data.bedrooms, city: result.data.city, lower: money(result.benchmark.lower), upper: money(result.benchmark.upper) })}</strong><small>{t('basis', { count: result.benchmark.listings })}</small><small>{t('grossNote')}</small></div> : <div className="estimate-income"><strong>{t('personalReview')}</strong><span>{t('personalReviewText', { city: result.data.city })}</span></div>}
    <a className="estimate-whatsapp" href={whatsappUrl(result.data, result.benchmark)} target="_blank" rel="noopener noreferrer"><WhatsAppIcon width={17} height={17}/>{t(result.channel === 'whatsapp' ? 'openWhatsapp' : 'continueWhatsapp')}</a>
    <button className="estimate-edit" onClick={() => { setResult(null); setStep(0); }}>{t('edit')}</button>
  </div>;

  return <form id="estimate" className="estimate-bar" noValidate onSubmit={event => { event.preventDefault(); if (step < 2) void next(); else void form.handleSubmit(submit)(event); }} aria-label={t('title')}>
    <div className="estimate-heading"><span><House size={15}/>{t('eyebrow')}</span><b>{step + 1}/3</b></div>
    <h2 ref={heading} tabIndex={-1}>{t('title')}</h2><p className="estimate-intro">{t('subtitle')}</p>
    <ol className="estimate-progress" aria-label={t('progress')}>{['property', 'plans', 'contact'].map((name, index) => <li key={name} className={index <= step ? 'is-active' : ''} aria-current={index === step ? 'step' : undefined}><span>{index < step ? <Check size={10}/> : index + 1}</span>{t(`steps.${name}`)}</li>)}</ol>
    <div className="estimate-fields estimate-step-fields" key={step}>
      {step === 0 && <>{select('type', estimateTypes)}{select('bedrooms', estimateBedrooms)}{input('city')}{input('address')}<datalist id="estimate-morocco-cities">{(fixedCity ? [fixedCity] : cities).map(city => <option key={city} value={city}/>)}</datalist><small className="estimate-full estimate-location-note">{t('allMorocco')}</small></>}
      {step === 1 && <>{select('objective', estimateGoals, true)}{select('duration', estimateDurations, true)}{select('ready', estimateStarts, true)}</>}
      {step === 2 && <>{input('fullName', true)}{input('email')}{input('phone')}<fieldset className="estimate-full estimate-channel"><legend>{t('fields.channel')}</legend>{(['email', 'whatsapp'] as const).map(channel => <label key={channel}><input type="radio" value={channel} disabled={channel === 'email' && !emailEnabled} {...register('channel')}/>{channel === 'email' ? <Mail size={15}/> : <WhatsAppIcon width={15} height={15}/>}<span>{channel === 'email' ? t('emailOption') : 'WhatsApp'}</span></label>)}</fieldset><div className="estimate-full"><label className="estimate-consent"><input type="checkbox" {...register('consent')} aria-invalid={!!errors.consent} aria-describedby={errors.consent ? 'estimate-consent-error' : undefined}/><span>{t('consent')}</span></label>{fieldError('consent')}<Link className="estimate-privacy" href={`/${locale}/privacy`} target="_blank" rel="noopener noreferrer">{t('privacy')}</Link></div><Turnstile onToken={onToken}/></>}
    </div>
    <div className="estimate-honeypot" aria-hidden="true"><label htmlFor="estimate-company">Company</label><input id="estimate-company" tabIndex={-1} autoComplete="off" {...register('honeypot')}/></div>
    {error && <p className="estimate-submit-error" role="alert">{error}</p>}
    <div className="estimate-actions">{step > 0 && <button type="button" className="estimate-back" disabled={isSubmitting} onClick={() => showStep(step - 1)} aria-label={t('back')}><ArrowLeft size={16}/></button>}<button className="estimate-next" type="submit" disabled={isSubmitting}>{isSubmitting ? <><LoaderCircle className="estimate-spinner" size={16}/>{t('sending')}</> : <>{t(step < 2 ? 'next' : 'submit')}<ArrowRight size={16}/></>}</button></div>
    <div className="estimate-footer">{t('footer')}</div>
  </form>;
}
