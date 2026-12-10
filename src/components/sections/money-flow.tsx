import { ArrowUpRight, Banknote, CreditCard, FileText, Landmark, MessageCircle, Smartphone } from 'lucide-react';
import { site, type Locale } from '@/config/site';
import { Reveal } from '@/components/ui/reveal';
import styles from './money-flow.module.css';

const content = {
  fr: {
    eyebrow: 'VOS REVENUS, EN TOUTE TRANSPARENCE',
    title: 'Votre argent ne passe jamais par nous.',
    intro: 'Votre annonce et votre compte Airbnb ou Booking.com restent à votre nom. COOHOSTY est simplement ajouté comme co-hôte.',
    steps: [
      { title: 'Le voyageur paie la plateforme.', text: 'Airbnb ou Booking.com encaisse la réservation. Pas COOHOSTY.' },
      { title: 'La plateforme vous paie directement.', text: 'Le versement arrive sur votre propre compte bancaire, au Maroc ou à l’étranger.' },
      { title: 'Le 1er du mois, votre rapport.', text: 'Réservations, revenus et dépenses avec leurs reçus, accompagnés de notre facture de commission.' },
      { title: 'Vous réglez par virement.', text: 'Sous 7 jours, après avoir tout vérifié.' },
    ],
    seeTitle: 'Ce que vous voyez, à tout moment',
    see: [
      'Vos réservations et vos versements en direct, dans votre application Airbnb ou Booking.com',
      'Un groupe WhatsApp dédié : chaque arrivée, chaque ménage, chaque dépense',
      'Un rapport mensuel clair, en PDF',
    ],
    note: 'Booking.com : versement direct lorsque le paiement en ligne est activé sur votre annonce.',
    cta: 'Une question sur les paiements ?',
    stepLabel: 'Étape',
  },
  en: {
    eyebrow: 'YOUR INCOME, FULLY TRANSPARENT',
    title: 'Your money never goes through us.',
    intro: 'Your listing and your Airbnb or Booking.com account stay in your name. COOHOSTY is simply added as a co-host.',
    steps: [
      { title: 'The guest pays the platform.', text: 'Airbnb or Booking.com collects the booking. Not COOHOSTY.' },
      { title: 'The platform pays you directly.', text: 'The payout goes to your own bank account, in Morocco or abroad.' },
      { title: 'On the 1st, your report.', text: 'Bookings, income and expenses with receipts, together with our commission invoice.' },
      { title: 'You pay by bank transfer.', text: 'Within 7 days, after checking everything.' },
    ],
    seeTitle: 'What you can see, at any time',
    see: [
      'Your bookings and payouts live, in your Airbnb or Booking.com app',
      'A dedicated WhatsApp group: every arrival, every cleaning, every expense',
      'A clear monthly report, as a PDF',
    ],
    note: 'Booking.com: direct payout when online payments are enabled on your listing.',
    cta: 'A question about payments?',
    stepLabel: 'Step',
  },
  ar: {
    eyebrow: 'مداخيلك بكل شفافية',
    title: 'أموالك لا تمر عبرنا أبدًا.',
    intro: 'يبقى إعلانك وحسابك على Airbnb أو Booking.com باسمك. تتم إضافة COOHOSTY فقط كمضيف مشارك.',
    steps: [
      { title: 'الضيف يدفع للمنصة.', text: 'Airbnb أو Booking.com هي التي تستلم مبلغ الحجز، وليس COOHOSTY.' },
      { title: 'المنصة تدفع لك مباشرة.', text: 'يصل المبلغ إلى حسابك البنكي الخاص، في المغرب أو في الخارج.' },
      { title: 'في الأول من كل شهر، تقريرك.', text: 'الحجوزات والمداخيل والمصاريف مع الإيصالات، مرفقة بفاتورة عمولتنا.' },
      { title: 'تدفع بتحويل بنكي.', text: 'خلال 7 أيام، بعد التحقق من كل شيء.' },
    ],
    seeTitle: 'ما تراه في أي وقت',
    see: [
      'حجوزاتك ومدفوعاتك مباشرة في تطبيق Airbnb أو Booking.com الخاص بك',
      'مجموعة واتساب خاصة: كل وصول، كل تنظيف، كل مصروف',
      'تقرير شهري واضح بصيغة PDF',
    ],
    note: 'Booking.com: دفع مباشر عندما يكون الدفع عبر الإنترنت مفعّلًا في إعلانك.',
    cta: 'سؤال حول المدفوعات؟',
    stepLabel: 'المرحلة',
  },
};

const stepIcons = [CreditCard, Landmark, FileText, Banknote];
const seeIcons = [Smartphone, MessageCircle, FileText];

export function MoneyFlow({ locale }: { locale: Locale }) {
  const t = content[locale];
  return <section className={`container section ${styles.money}`} id="money-flow" aria-labelledby="money-flow-title">
    <Reveal className={styles.heading}>
      <span className="eyebrow">{t.eyebrow}</span>
      <h2 id="money-flow-title">{t.title}</h2>
      <p>{t.intro}</p>
    </Reveal>
    <ol className={styles.steps}>
      {t.steps.map((step, index) => {
        const Icon = stepIcons[index];
        return <li key={index} className={styles.step}>
          <Reveal delay={index * 0.1}>
            <div className={styles.stepTop}><span className={styles.icon}><Icon size={20} aria-hidden="true"/></span><span className={styles.number}>{t.stepLabel} {index + 1}</span></div>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </Reveal>
        </li>;
      })}
    </ol>
    <Reveal className={styles.panel} delay={0.15}>
      <div className={styles.see}>
        <h3>{t.seeTitle}</h3>
        <ul>{t.see.map((item, index) => {
          const Icon = seeIcons[index];
          return <li key={index}><Icon size={17} aria-hidden="true"/><span>{item}</span></li>;
        })}</ul>
      </div>
      <a className={styles.cta} href={site.whatsapp} target="_blank" rel="noopener noreferrer">{t.cta}<ArrowUpRight size={16} aria-hidden="true"/></a>
    </Reveal>
    <p className={styles.note}>{t.note}</p>
  </section>;
}
