import { ArrowRight, ClipboardList, Camera, KeyRound, Wallet } from 'lucide-react';
import type { Locale } from '@/config/site';
import { Reveal } from '@/components/ui/reveal';
import styles from './how-it-works.module.css';

const content = {
  fr: {
    eyebrow: 'COMMENT ÇA MARCHE',
    title: '4 étapes, et vous n’avez plus rien à gérer.',
    steps: [
      ['Vous décrivez votre logement', '2 minutes en ligne. On vous répond sur WhatsApp avec une estimation gratuite.'],
      ['On prépare votre annonce', 'Photos, texte et prix sur Airbnb, Booking et Vrbo, adaptés à votre ville.'],
      ['On gère au quotidien', 'Messages, arrivées, ménage et avis. Sur place à Casablanca et Meknès, à distance ailleurs.'],
      ['Vous recevez vos revenus', 'Airbnb, Booking ou Vrbo vous paient directement. Nous prenons 15 à 20 %.'],
    ],
    step: 'Étape',
    action: 'Recevoir mon estimation gratuite',
  },
  en: {
    eyebrow: 'HOW IT WORKS',
    title: '4 steps, and nothing left for you to manage.',
    steps: [
      ['You describe your property', '2 minutes online. We reply on WhatsApp with a free estimate.'],
      ['We prepare your listing', 'Photos, description and pricing on Airbnb, Booking and Vrbo, tailored to your city.'],
      ['We run it day to day', 'Messages, check-ins, cleaning and reviews. On site in Casablanca and Meknes, remotely elsewhere.'],
      ['You receive your income', 'Airbnb, Booking or Vrbo pay you directly. We take 15 to 20%.'],
    ],
    step: 'Step',
    action: 'Get my free estimate',
  },
  ar: {
    eyebrow: 'كيف تعمل الخدمة؟',
    title: '4 خطوات بسيطة، ولن تحتاج إلى إدارة أي شيء.',
    steps: [
      ['صِف لنا عقارك', 'دقيقتان فقط عبر الموقع، ثم نرسل لك تقديراً مجانياً لأرباحك عبر واتساب.'],
      ['نُجهّز إعلانك', 'الصور والوصف والأسعار على Airbnb وBooking وVrbo، بما يناسب مدينتك.'],
      ['نُدير كل شيء يومياً', 'الرد على الضيوف، الاستقبال، التنظيف والتقييمات. حضورياً في الدار البيضاء ومكناس، وعن بُعد في باقي المدن.'],
      ['تحصل على أرباحك', 'تدفع لك Airbnb وBooking وVrbo مباشرة، ونأخذ عمولة بين 15 و20 % فقط.'],
    ],
    step: 'الخطوة',
    action: 'احصل على تقدير مجاني لأرباحك',
  },
} satisfies Record<Locale, { eyebrow: string; title: string; steps: [string, string][]; step: string; action: string }>;

const icons = [ClipboardList, Camera, KeyRound, Wallet];

export function HowItWorks({ locale }: { locale: Locale }) {
  const copy = content[locale];
  return (
    <section id="how-it-works" className={`section ${styles.section}`} aria-labelledby="how-it-works-title">
      <Reveal className="container">
        <div className={styles.heading}><span className={styles.eyebrow}>{copy.eyebrow}</span><h2 id="how-it-works-title">{copy.title}</h2></div>
        <ol className={styles.steps}>
          {copy.steps.map(([title, text], index) => { const Icon = icons[index]; return (
            <li key={title} className={styles.step}>
              <div className={styles.top}><span className={styles.icon}><Icon size={24} aria-hidden="true"/></span><span className={styles.number}>{copy.step} {index + 1}</span></div>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ); })}
        </ol>
        <div className={styles.actionRow}><a href="#estimate" className={styles.action}>{copy.action}<ArrowRight size={20} aria-hidden="true"/></a></div>
      </Reveal>
    </section>
  );
}
