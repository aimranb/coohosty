import { serviceArea } from './service-area';
import type { Locale } from '@/config/site';
import { type CityMarket, cityName, getCohostingCity, isOnSiteMarket } from '@/config/cohosting-cities';
import { marrakechMessages } from './marrakech-messages';

export const cohostingCopy = {
  fr: { eyebrow: 'COHOSTING · GESTION COMPLÈTE', title: 'Votre bien.', accent: 'Notre attention.', intro: 'Vous nous confiez les clés. Nous prenons soin de votre annonce, de vos voyageurs et de votre logement.', discover: 'Découvrir les services', start: 'Parlons de votre bien', commissionEyebrow: 'UNE COMMISSION. UN ACCOMPAGNEMENT COMPLET.', commissionTitle: 'Le service est complet.', commissionAccent: 'La commission, simplement 20 %.', rateLabel: 'de commission par réservation', rateNote: 'Gestion complète à Casablanca et Meknès : 20 %. Gestion digitale dans les autres villes : 15 %.', example: 'Votre commission, en clair', base: 'Montant versé par Airbnb', reservation: 'Une réservation', month: 'Le total du mois', management: 'Commission COOHOSTY', balance: 'Solde avant autres frais', explanation: '20 % sur chaque réservation ou 20 % sur leur total : à base identique, le résultat est le même.', terms: 'Exemple indicatif. La commission est calculée sur le montant versé par Airbnb pour chaque réservation ; les frais de ménage payés par le voyageur couvrent le ménage. Les taxes et dépenses complémentaires sont précisées dans le devis.', services: 'Tout ce qui fait un séjour réussi.', servicesIntro: 'Les mêmes services COHOST dans toutes nos villes. Une organisation adaptée à votre logement.', localTitle: 'Le même soin.', localAccent: 'Une attention locale.', areaLabel: 'Votre quartier, votre logement', localNote: 'Le périmètre et les modalités d’intervention sont définis avec vous avant le démarrage.', citiesTitle: 'Nos villes. La même exigence.', ratesShort: 'Gestion complète 20 % · Digitale 15 %', cityLink: 'Découvrir le cohosting', faqTitle: 'Les réponses, simplement.', faqRate: 'Comment se calcule la commission de 20 % ?', faqServices: 'Quels services sont compris ?', faqExpenses: 'Qu’en est-il du ménage et des autres frais ?', expenses: 'La gestion des prestations fait partie de notre accompagnement. Le devis distingue la commission, les frais de plateforme, le ménage, les taxes et les dépenses d’entretien éventuelles. Leur traitement est précisé avant tout engagement.', faqStart: 'Comment confier mon logement ?', startAnswer: 'Présentez votre logement dans le formulaire. Nous étudions ses caractéristiques et son emplacement, puis vous proposons un périmètre de gestion et un devis adapté.', formTitle: 'Votre prochain séjour commence ici.', photo: 'Illustration de logement', home: 'Accueil', breadcrumb: 'Cohosting', guide: 'Le guide pour propriétaires', serviceScope: 'Les modalités et le périmètre des prestations sont précisés dans votre devis.' },
  en: { eyebrow: 'COHOSTING · COMPLETE MANAGEMENT', title: 'Your property.', accent: 'Our attention.', intro: 'You hand us the keys. We care for your listing, your guests and your home.', discover: 'Explore the services', start: 'Let’s discuss your property', commissionEyebrow: 'ONE COMMISSION. COMPLETE SUPPORT.', commissionTitle: 'A complete service.', commissionAccent: 'Simply 20% commission.', rateLabel: 'commission per booking', rateNote: 'Full management in Casablanca and Meknes: 20%. Digital management in other cities: 15%.', example: 'Your commission, clearly', base: 'Airbnb payout amount', reservation: 'One booking', month: 'Monthly total', management: 'COOHOSTY commission', balance: 'Balance before other costs', explanation: '20% on each booking or 20% on their total: with the same calculation basis, the result is identical.', terms: 'Illustrative calculation. The commission is calculated on the amount Airbnb pays out for each booking; the cleaning fee paid by guests covers cleaning. Taxes and additional expenses are specified in your quote.', services: 'Everything behind a great stay.', servicesIntro: 'The same COHOST services in all our cities, organised around your property.', localTitle: 'The same care.', localAccent: 'Local attention.', areaLabel: 'Your neighbourhood, your property', localNote: 'Service coverage and arrangements are agreed with you before management begins.', citiesTitle: 'Our cities. The same care.', ratesShort: 'Full management 20% · Digital 15%', cityLink: 'Explore cohosting', faqTitle: 'Clear answers.', faqRate: 'How is the 20% commission calculated?', faqServices: 'Which services are included?', faqExpenses: 'What about cleaning and other costs?', expenses: 'Coordinating services is part of our support. Your quote distinguishes management commission, platform fees, cleaning, taxes and any maintenance costs. Their treatment is specified before you commit.', faqStart: 'How do I get started?', startAnswer: 'Describe your property in the form. We review its features and location, then propose a suitable management scope and quote.', formTitle: 'Your next stay starts here.', photo: 'Property illustration', home: 'Home', breadcrumb: 'Cohosting', guide: 'The owner’s guide', serviceScope: 'Service terms and scope are specified in your quote.' },
  ar: { eyebrow: 'COHOSTING · إدارة متكاملة', title: 'عقارك.', accent: 'اهتمامنا.', intro: 'تسلّمنا المفاتيح، ونهتم بإعلانك وضيوفك وعقارك.', discover: 'اكتشف الخدمات', start: 'لنتحدث عن عقارك', commissionEyebrow: 'عمولة واحدة. عناية متكاملة.', commissionTitle: 'الخدمة متكاملة.', commissionAccent: 'والعمولة ببساطة 20%.', rateLabel: 'عمولة عن كل حجز', rateNote: 'الإدارة الكاملة في الدار البيضاء ومكناس: 20%. الإدارة الرقمية في المدن الأخرى: 15%.', example: 'عمولتك بوضوح', base: 'المبلغ الذي يدفعه Airbnb', reservation: 'حجز واحد', month: 'مجموع الشهر', management: 'عمولة COOHOSTY', balance: 'الرصيد قبل المصاريف الأخرى', explanation: '20% من كل حجز أو 20% من مجموع الحجوزات: النتيجة نفسها عند اعتماد أساس الحساب نفسه.', terms: 'حساب توضيحي. تُحسب العمولة على المبلغ الذي يدفعه Airbnb عن كل حجز، ورسوم التنظيف التي يدفعها الضيف تغطي التنظيف. تُحدد الضرائب والمصاريف الإضافية في عرض السعر.', services: 'كل ما يجعل الإقامة ناجحة.', servicesIntro: 'خدمات COHOST نفسها في جميع مدننا، بتنظيم يناسب عقارك.', localTitle: 'العناية نفسها.', localAccent: 'باهتمام محلي.', areaLabel: 'حيّك وعقارك', localNote: 'يتم الاتفاق معك على نطاق الخدمة وكيفية التدخل قبل بدء الإدارة.', citiesTitle: 'مدننا. العناية نفسها.', ratesShort: 'إدارة كاملة 20% · رقمية 15%', cityLink: 'اكتشف إدارة العقار', faqTitle: 'إجابات واضحة.', faqRate: 'كيف تُحسب عمولة 20%؟', faqServices: 'ما الخدمات المشمولة؟', faqExpenses: 'ماذا عن التنظيف والمصاريف الأخرى؟', expenses: 'تنسيق الخدمات جزء من مرافقتنا. يوضح عرض السعر عمولة الإدارة ورسوم المنصة والتنظيف والضرائب ومصاريف الصيانة المحتملة قبل أي التزام.', faqStart: 'كيف أبدأ؟', startAnswer: 'قدّم تفاصيل عقارك في الاستمارة. ندرس خصائصه وموقعه، ثم نقترح نطاق إدارة وعرض سعر مناسبين.', formTitle: 'إقامتك القادمة تبدأ هنا.', photo: 'صورة توضيحية للعقار', home: 'الرئيسية', breadcrumb: 'إدارة العقارات', guide: 'دليل المالك', serviceScope: 'تُحدد شروط الخدمات ونطاقها في عرض السعر.' },
} satisfies Record<Locale, Record<string, string>>;

for (const locale of ['fr', 'en', 'ar'] as const) {
  Object.assign(cohostingCopy[locale], {intro:serviceArea[locale].description, servicesIntro:serviceArea[locale].description, serviceScope:serviceArea[locale].description, localNote:serviceArea[locale].local, expenses:serviceArea[locale].description,
    eyebrow:locale==='fr'?'COHOSTING · GESTION DIGITALE':locale==='en'?'COHOSTING · DIGITAL MANAGEMENT':'إدارة رقمية',
    localAccent:locale==='fr'?'Votre organisation locale.':locale==='en'?'Your local arrangements.':'ترتيباتك المحلية.',
    commissionTitle:locale==='fr'?'Votre gestion digitale.':locale==='en'?'Your digital management.':'إدارتك الرقمية.'});
}

const cityDescriptions = {
  "meknes": {
    "fr": "Pour votre logement à Meknès, nous proposons une gestion complète : annonces, tarifs, réservations et messages, mais aussi ménage, linge, remise des clés et accueil des voyageurs, assurés par notre équipe à Meknès.",
    "en": "For your property in Meknes, we offer full management: listings, rates, bookings and messages, as well as cleaning, linen, key handover and guest check-in, handled by our team in Meknes.",
    "ar": "نقدم لعقارك في مكناس إدارة كاملة: الإعلانات والأسعار والحجوزات والرسائل، وكذلك التنظيف والمفروشات وتسليم المفاتيح واستقبال الضيوف، بواسطة فريقنا في مكناس."
  },
  "fes": {
    "fr": "Nous accompagnons déjà des propriétaires à Fès. Nous gérons votre annonce, vos tarifs, vos réservations et vos messages, et coordonnons le ménage, les clés et l’accueil avec des intervenants locaux.",
    "en": "We already work with property owners in Fez. We manage your listing, rates, bookings and messages, and coordinate cleaning, keys and check-in with local providers.",
    "ar": "نرافق بالفعل ملاكًا في فاس. ندير إعلانك وأسعارك وحجوزاتك ورسائلك، وننسق التنظيف وتسليم المفاتيح واستقبال الضيوف مع متدخلين محليين."
  },
  "rabat": {
    "fr": "Pour votre logement à Rabat, nous gérons votre annonce, vos tarifs, vos réservations et vos messages. Depuis Casablanca, notre équipe coordonne le ménage, les clés et l’accueil avec des intervenants locaux.",
    "en": "For your property in Rabat, we manage your listing, rates, bookings and messages. From Casablanca, our team coordinates cleaning, keys and check-in with local providers.",
    "ar": "ندير إعلانك وأسعارك وحجوزاتك ورسائلك لعقارك في الرباط. ينسق فريقنا من الدار البيضاء التنظيف وتسليم المفاتيح واستقبال الضيوف مع متدخلين محليين."
  },
  "marrakech": {
    "fr": "Pour votre logement à Marrakech, nous proposons la gestion digitale des annonces, des tarifs, des réservations et des messages. Les clés, le ménage et les interventions nécessitent des prestataires locaux organisés séparément.",
    "en": "For your property in Marrakech, we offer digital management of listings, rates, bookings and messages. Keys, cleaning and physical work require separately arranged local providers.",
    "ar": "نقدم إدارة رقمية للإعلانات والأسعار والحجوزات والرسائل لعقارك في مراكش. يتطلب تسليم المفاتيح والتنظيف والتدخلات ترتيبات محلية منفصلة."
  },
  "casablanca": {
    "fr": "Pour votre logement à Casablanca, nous proposons une gestion complète : annonces, tarifs, réservations et messages, mais aussi ménage, linge, remise des clés et accueil des voyageurs, assurés par notre équipe sur place.",
    "en": "For your property in Casablanca, we offer full management: listings, rates, bookings and messages, as well as cleaning, linen, key handover and guest check-in, handled by our on-site team.",
    "ar": "نقدم لعقارك في الدار البيضاء إدارة كاملة: الإعلانات والأسعار والحجوزات والرسائل، وكذلك التنظيف والمفروشات وتسليم المفاتيح واستقبال الضيوف، بواسطة فريقنا في عين المكان."
  },
  "tanger": {
    "fr": "Pour votre logement à Tanger, nous proposons la gestion digitale des annonces, des tarifs, des réservations et des messages. Les clés, le ménage et les interventions nécessitent des prestataires locaux organisés séparément.",
    "en": "For your property in Tanger, we offer digital management of listings, rates, bookings and messages. Keys, cleaning and physical work require separately arranged local providers.",
    "ar": "نقدم إدارة رقمية للإعلانات والأسعار والحجوزات والرسائل لعقارك في طنجة. يتطلب تسليم المفاتيح والتنظيف والتدخلات ترتيبات محلية منفصلة."
  }
};
export function cityDescription(market: CityMarket, locale: Locale) { return cityDescriptions[market][locale]; }
const onSiteCopy = {
  fr: { eyebrow: 'COHOSTING · GESTION COMPLÈTE', localAccent: 'Notre équipe, sur place.', commissionTitle: 'Votre gestion complète.' },
  en: { eyebrow: 'COHOSTING · FULL MANAGEMENT', localAccent: 'Our team, on site.', commissionTitle: 'Your full management.' },
  ar: { eyebrow: 'إدارة كاملة', localAccent: 'فريقنا في عين المكان.', commissionTitle: 'إدارتك الكاملة.' },
} satisfies Record<Locale, Record<string, string>>;
/** City pages share one copy; cities with an on-site team get full-management wording. */
/** Swaps the 20% full-management rate for the 15% digital rate in a text. */
export function withDigitalRate(text: string) { return text.replaceAll('20 %', '15 %').replaceAll('20%', '15%'); }
export function cityCopy(market: CityMarket, locale: Locale) {
  if (isOnSiteMarket(market)) return { ...cohostingCopy[locale], ...onSiteCopy[locale] };
  return Object.fromEntries(Object.entries(cohostingCopy[locale]).map(([key, value]) => [key, key === 'rateNote' ? value : withDigitalRate(value)])) as typeof cohostingCopy[typeof locale];
}
export function citySeoTitle(market: CityMarket, locale: Locale) {
  const name = cityName(market, locale);
  if (isOnSiteMarket(market)) return locale === 'fr' ? `Conciergerie Airbnb à ${name} : gestion complète | COOHOSTY` : locale === 'en' ? `Airbnb co-hosting in ${name}: full management | COOHOSTY` : `إدارة كاملة لعقارك في ${name} | COOHOSTY`;
  return locale === 'fr' ? `Co-hosting digital à ${name} | COOHOSTY` : locale === 'en' ? `Digital co-hosting in ${name} | COOHOSTY` : `إدارة رقمية لعقارك في ${name} | COOHOSTY`;
}
export function citySeoDescription(market: CityMarket, locale: Locale) {
  const name = cityName(market, locale);
  return `${name} : ${serviceArea[locale].description}`;
}
export function getCityMessages(market: CityMarket, locale: Locale) {
  const name = cityName(market, locale);
  const originalName = locale === 'ar' ? 'مراكش' : 'Marrakech';
  const base = JSON.parse(JSON.stringify(marrakechMessages[locale]).replaceAll(originalName, name)) as typeof marrakechMessages[typeof locale];
  // Local content must describe this city, not inherit Marrakech neighbourhoods.
  base.faq.items.onSite.answer = cityDescription(market, locale);
  base.estimate.placeholders.city = getCohostingCity(market).name;
  base.faq.items.price.answer = `${cityCopy(market, locale).explanation} ${cityCopy(market, locale).terms}`;
  return isOnSiteMarket(market) ? base : JSON.parse(withDigitalRate(JSON.stringify(base))) as typeof base;
}
