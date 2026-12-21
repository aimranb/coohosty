'use client';

import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import {
  ArrowRight, ChartNoAxesCombined, Check, ChevronDown, Circle, CircleCheck,
  Clock3, Camera, ClipboardCheck, LoaderCircle, MapPin, Minus, RotateCcw,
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

export function LandingHero({ children }: { children: ReactNode }) {
  const t = useTranslations('listingAudit.landing');
  return <div className={ui.hero}>
    <div className={ui.lead}>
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
        <dt>{t('market')}</dt><dd dir="ltr">680 – 900 MAD</dd>
        <dt>{t('gross')}</dt><dd dir="ltr">8 200 – 11 000 MAD</dd>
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

export function Offer() {
  const t = useTranslations('listingAudit');
  const rows = ['brand', 'landing.one', 'landing.fixes', 'landing.titles', 'landing.seasons', 'landing.strategy', 'landing.pdf', 'landing.follow'];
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

export function LandingDetails({ start }: { start: () => void }) {
  const t = useTranslations('listingAudit.landing');
  const locale = useLocale();
  return <>
    <ul className={ui.benefits}>
      {[ClipboardCheck, MapPin, Camera, RotateCcw].map((Icon, i) => <li key={i}><Icon size={22}/>{t(['benefits','benchmark','gallery','follow'][i])}</li>)}
    </ul>
    <section className={ui.how}>
      <h2>{t('process')}</h2>
      <ol>{[1, 2, 3].map(n => <li key={n}><span>0{n}</span><h3>{t('step' + n)}</h3><p>{t('step' + n + 'Body')}</p></li>)}</ol>
      {/* Guide vidéo filmé sur le site : seulement en français pour l'instant. */}
      {locale === 'fr' && <figure className={ui.video}>
        <video controls playsInline preload="none" poster="/videos/guide-coohosty-score-fr-v1.jpg" aria-label={t('videoLabel')}>
          <source src="/videos/guide-coohosty-score-fr-v1.mp4" type="video/mp4"/>
        </video>
        <figcaption>{t('videoCaption')}</figcaption>
      </figure>}
    </section>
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

export function AuditProgress({ stage }: { stage: AuditStage }) {
  const t = useTranslations('listingAudit.landing');
  const index = { reading: 0, photos: 1, analysis: 2, report: 3 }[stage];
  return <section className={ui.progress}>
    <div className={ui.brand}><Clock3 size={18}/>{t('duration')}</div>
    <h2>{t('processing')}</h2>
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
