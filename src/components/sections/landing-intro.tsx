import { ArrowRight, MapPin, Check } from 'lucide-react';
import Link from 'next/link';
import type { Locale } from '@/config/site';
import { cohostingCities } from '@/config/cohosting-cities';
import { Reveal } from '@/components/ui/reveal';
import styles from './landing-intro.module.css';
import { PlatformBackground } from './platform-background';
import { LandingReviews } from './landing-reviews';

const content = {
  fr: { title: 'On gère votre logement.', accent: 'Vous encaissez.', intro: "Annonce, prix, voyageurs, ménage : COOHOSTY s’occupe de tout. Vos revenus sont versés directement par Airbnb, Booking ou Vrbo sur votre compte.", services: ['15 à 20 % de commission', 'Payé directement par les plateformes', 'Estimation gratuite'], action: 'Recevoir mon estimation gratuite', cities: ['Casablanca', 'Meknès', 'Fès', 'Rabat'], note: "Gestion digitale au Maroc. Gestion physique à Casablanca et Meknès." },
  en: { title: 'We manage your property.', accent: 'You get paid.', intro: "Listing, pricing, guests, cleaning: COOHOSTY handles it all. Airbnb, Booking or Vrbo pay your income straight into your account.", services: ['15–20% commission', 'Paid directly by the platforms', 'Free estimate'], action: 'Get my free estimate', cities: ['Casablanca', 'Meknes', 'Fez', 'Rabat'], note: "Digital management across Morocco. On-site management in Casablanca and Meknes." },
  ar: { title: 'نُدير عقارك،', accent: 'وأنت تربح.', intro: "من الإعلان والأسعار إلى استقبال الضيوف والتنظيف، تتكفّل COOHOSTY بكل شيء. وتصلك أرباحك مباشرة من Airbnb وBooking وVrbo إلى حسابك البنكي.", services: ['عمولة بين 15 و20 %', 'الدفع مباشرة من المنصات إلى حسابك', 'تقدير مجاني لأرباحك'], action: 'احصل على تقدير مجاني لأرباحك', cities: ['الدار البيضاء', 'مكناس', 'فاس', 'الرباط'], note: "إدارة رقمية في المغرب. إدارة ميدانية في الدار البيضاء ومكناس." },
};

export function LandingIntro({ locale }: { locale: Locale }) {
  const copy = content[locale];
  return (
    <section className={styles.intro} aria-labelledby="landing-title">
      <PlatformBackground locale={locale}/>
      <div className={styles.inner}>
        <Reveal duration={1100}><h1 id="landing-title">{copy.title} <span className={styles.titleAccent}>{copy.accent}<svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M4 13 Q95 2 196 10" /></svg></span></h1></Reveal>
        <Reveal delay={0.25} duration={1100}><p className={styles.description}>{copy.intro}</p></Reveal>
        <Reveal delay={0.5} duration={1100} className={styles.services}>
          {copy.services.map(service => <span key={service}><Check size={20} aria-hidden="true"/>{service}</span>)}
        </Reveal>
        <Reveal delay={0.75} duration={1100}><a href="#estimate" className={styles.cta}>{copy.action}<ArrowRight size={23} aria-hidden="true"/></a></Reveal>
        <Reveal delay={1.0} duration={1100} className={styles.presence}>
          <div className={styles.cities}>{copy.cities.map(city => { const page = cohostingCities.find(item => item.names[locale] === city); return page ? <Link key={city} href={`/${locale}${page.path}`}><MapPin size={15} aria-hidden="true"/>{city}</Link> : <span key={city}><MapPin size={15} aria-hidden="true"/>{city}</span>; })}</div>
          <p>{copy.note}</p>
        </Reveal>
        <Reveal delay={1.25} duration={1100}><LandingReviews locale={locale}/></Reveal>
      </div>
    </section>
  );
}
