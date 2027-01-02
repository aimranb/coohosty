'use client';

import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight, ChartNoAxesCombined, Check, ChevronDown, Circle, CircleCheck,
  Clock3, Camera, ClipboardCheck, LoaderCircle, MapPin, Minus, Play, RotateCcw,
} from 'lucide-react';
import type { AuditStage } from '@/lib/listing-progress';
import ui from './audit-landing.module.css';

// An anonymised Gauthier test using simulated owner settings. The public
// preview gives a total, not item weights. The visual bars are illustrative.
function SampleCard() {
  const t = useTranslations('listingAudit.landing');
  return <aside className={ui.sample} aria-label={t('example')}>
    <div className={ui.picture}>
      <Image src="/images/optimized/hero-interior-warm-98ad1d0a55.webp" alt={t('picture')} fill
        sizes="(max-width: 820px) 92vw, 460px" loading="eager"/>
      <span>{t('example')}</span>
    </div>
    <div className={ui.summary}>
      <div className={ui.ring} dir="ltr"><div><strong>73</strong><small>/ 100</small></div></div>
      <div><h2><MapPin size={16}/>{t('place')}</h2><p>{t('unit')}</p></div>
    </div>
    <div className={ui.bars} aria-hidden="true">
      {(['photo', 'price', 'description'] as const).map((name, i) =>
        <div key={name}><span>{t(name)}</span><i><span style={{ width: ['81%', '62%', '74%'][i] }}/></i></div>)}
    </div>
    <a href="#audit-example" className={ui.exampleLink}>{t('open')} <ArrowRight size={17}/></a>
  </aside>;
}

export function LandingHero({ children, before }: { children: ReactNode; before?: ReactNode }) {
  const t = useTranslations('listingAudit.landing');
  return <div className={ui.hero}>
    <div className={ui.lead}>
      {before}
      <div className={ui.brand}><ChartNoAxesCombined size={21}/>Coohosty Score</div>
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      {children}
      <div className={ui.promise}><span><Check size={15}/>{t('promise')}</span><a href="#audit-offer">{t('upgrade')}</a></div>
    </div>
    <SampleCard/>
  </div>;
}

function Example() {
  const t = useTranslations('listingAudit.landing');
  const [selected, setSelected] = useState(0);
  return <section id="audit-example" tabIndex={-1} className={ui.example}>
    <div>
      <div className={ui.brand}><MapPin size={18}/>{t('place')}</div>
      <h2>{t('demoTitle')}</h2>
      <p className={ui.caption}>{t('caption')}</p>
      <dl className={ui.stats}>
        <dt>{t('market')}</dt><dd dir="ltr">690 – 870 MAD</dd>
        <dt>{t('gross')}</dt><dd dir="ltr">8 100 – 10 900 MAD</dd>
      </dl>
      <div className={ui.confidence} data-level="indicative"><strong>{t('indicative')}</strong></div>
      <p className={ui.caption}>{t('evidence')}</p>
    </div>
    <div className={ui.accordion}>
      {(['instant','arrival','cover','amenities','copy'] as const).map((name, i) =>
        <div key={name}>
          <button type="button" aria-expanded={i === selected} aria-controls={'fix-' + name} onClick={() => setSelected(i === selected ? -1 : i)}>
            <span>0{i + 1}</span>{t(name)}<ChevronDown size={18}/>
          </button>
          <p hidden={i !== selected} id={'fix-' + name}>{t(name + 'Text')}</p>
        </div>)}
    </div>
  </section>;
}

// Résultat réel d'un client, publié avec son accord (25 décembre 2026) : audit AUD-2U5ZTC, mêmes données avant et après.
// Ni le nom du propriétaire ni le lien de l'annonce ne sont affichés.
function Proof() {
  const t = useTranslations('listingAudit.proof');
  return <div className={ui.proof}>
    <div>
      <div className={ui.brand}><MapPin size={18}/>{t('place')}</div>
      <h2>{t('title')}</h2>
      <p className={ui.scores} dir="ltr"><span>64</span><ArrowRight size={30} aria-hidden="true"/><strong>94</strong><small>/ 100</small></p>
      <p className={ui.caption}>{t('note')}</p>
    </div>
    <ul>{(['one', 'two', 'three', 'four'] as const).map(id => <li key={id}><Check size={19} aria-hidden="true"/>{t(id)}</li>)}</ul>
  </div>;
}

export function Offer() {
  const t = useTranslations('listingAudit');
  const rows = ['brand', 'landing.one', 'landing.applied', 'landing.fixes', 'landing.titles', 'landing.seasons', 'landing.strategy', 'landing.pdf', 'landing.follow'];
  const tick = (included: boolean) => included
    ? <Check size={19} aria-label={t('landing.included')} role="img"/>
    : <Minus size={15} aria-label={t('landing.excluded')} role="img"/>;
  return <section className={ui.offer} id="audit-offer" tabIndex={-1}>
    <h2>{t('landing.compare')}</h2>
    <table>
      <thead><tr><th scope="col">{t('landing.feature')}</th><th scope="col">{t('freeTitle')}</th><th scope="col">{t('landing.full')}</th></tr></thead>
      <tbody>{rows.map((name, i) => <tr key={name}>
        <th scope="row">{t(name)}</th><td>{tick(i < 2)}</td><td>{tick(true)}</td>
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">{t('landing.price')}</th><td dir="ltr">0 MAD</td><td dir="ltr">490 MAD</td></tr></tfoot>
    </table>
    <p className={ui.credit}><CircleCheck size={20}/>{t('landing.credit')}</p>
  </section>;
}

// La démo existe en français (avec voix) et en anglais (sous-titres). Rien n'est téléchargé avant le clic, sauf l'image.
const guides: Record<string, string> = { fr: '/videos/guide-coohosty-score-fr-v3', en: '/videos/guide-coohosty-score-en-v3' };

function Guide({ src }: { src: string }) {
  const t = useTranslations('listingAudit.landing');
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  return <figure className={ui.video}>
    <div>
      <video ref={video} src={`${src}.mp4`} poster={`${src}.webp`} preload="none" playsInline controls={started} aria-label={t('video')} onPlay={() => setStarted(true)}/>
      {!started && <button type="button" aria-label={t('video')} onClick={() => { setStarted(true); void video.current?.play().catch(() => {}); }}><span><Play size={30} fill="currentColor" aria-hidden="true"/></span></button>}
    </div>
    <figcaption>{t('video')}</figcaption>
  </figure>;
}

export function LandingDetails({ start }: { start: () => void }) {
  const t = useTranslations('listingAudit.landing');
  const guide = guides[useLocale()];
  return <>
    <ul className={ui.benefits}>
      {[ClipboardCheck, MapPin, Camera, RotateCcw].map((Icon, i) => <li key={i}><Icon size={22}/>{t(['benefits','benchmark','gallery','follow'][i])}</li>)}
    </ul>
    <section className={ui.how}>
      <h2>{t('process')}</h2>
      <div className={guide ? ui.guided : undefined}>
        {guide && <Guide src={guide}/>}
        <ol>{[1, 2, 3].map(n => <li key={n}><span>0{n}</span><h3>{t('step' + n)}</h3><p>{t('step' + n + 'Body')}</p></li>)}</ol>
      </div>
    </section>
    <Proof/>
    <Example/>
    <Offer/>
    <div className={ui.repeat}><button type="button" className={ui.primary} onClick={start}>{t('start')}<ArrowRight size={18}/></button></div>
    <section className={ui.faq}><h2>{t('faq')}</h2>
      {[1,2,3,4].map(n => <details key={n}>
        <summary>{t('q' + n)}<ChevronDown size={19}/></summary><p>{t('a' + n)}</p>
      </details>)}
    </section>
  </>;
}

export function AuditProgress({ stage, thanks }: { stage: AuditStage; thanks?: boolean }) {
  const t = useTranslations('listingAudit.landing'), flow = useTranslations('listingAudit.flow');
  const index = { reading: 0, photos: 1, analysis: 2, report: 3 }[stage];
  return <section className={ui.progress}>
    <div className={ui.brand}><Clock3 size={18}/>{t('duration')}</div>
    <h2>{thanks ? flow('waitThanks') : t('processing')}</h2>
    <ol aria-live="polite">
      {['reading', 'photos', 'analysis', 'advice', 'report'].map((name, i) => {
        const n = [0, 1, 2, 2, 3][i];
        return <li key={name} data-state={n < index ? 'done' : n === index ? 'active' : 'waiting'} aria-current={n === index ? 'step' : undefined}>
          {n < index ? <CircleCheck size={21}/> : n === index ? <LoaderCircle size={21} className="spinner"/> : <Circle size={21}/>}{t(name)}
        </li>;
      })}
    </ol>
  </section>;
}
