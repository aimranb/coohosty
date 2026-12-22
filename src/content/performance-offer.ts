import type { Locale } from '@/config/site';

type Pair = { title: string; body: string };
export type PerformanceOfferCopy = {
  metaTitle: string; metaDescription: string; link: string; linkHint: string;
  kicker: string; title: string; intro: string; cta: string; score: string; places: string; message: string;
  calcTitle: string; reference: string; after: string; added: string; share: string; kept: string; calcNote: string; nothing: string;
  howTitle: string; steps: Pair[];
  baseTitle: string; baseIntro: string; rules: Pair[];
  tableTitle: string; month: string; before: string; nights: string; market: string; ref: string; real: string; total: string; result: string; tableNote: string;
  fitTitle: string; yesTitle: string; yes: string[]; noTitle: string; no: string[];
  faqTitle: string; faq: Pair[];
};

export const performanceOfferContent: Record<Locale, PerformanceOfferCopy> = {
  fr: {
    metaTitle: 'Payez au résultat : 30 % du revenu ajouté | COOHOSTY',
    metaDescription: 'À Casablanca, COOHOSTY améliore votre annonce Airbnb et vos prix. Vous payez 30 % du revenu ajouté, et rien si votre revenu ne monte pas.',
    link: 'Casablanca : payez au résultat', linkHint: '30 % du revenu ajouté, rien sans hausse.',
    kicker: 'Offre pilote à Casablanca', title: 'Payez seulement ce qu’on ajoute.',
    intro: 'Nous améliorons votre annonce Airbnb et vos prix. Si votre revenu monte, vous nous payez 30 % de la hausse. S’il ne monte pas, vous ne payez rien.',
    cta: 'Demander une place', score: 'Voir ma note gratuite', places: '3 logements pour commencer',
    message: 'Bonjour COOHOSTY, je suis intéressé par l’offre « payer au résultat » à Casablanca. Voici le lien de mon annonce : ',
    calcTitle: 'Faites le calcul', reference: 'Votre revenu mensuel de départ', after: 'Votre revenu mensuel après', added: 'Revenu ajouté', share: 'Vous nous payez (30 %)', kept: 'Vous gardez en plus',
    calcNote: 'Simulation avec vos propres chiffres. Ce n’est pas une promesse de revenu.', nothing: 'Pas de hausse : vous ne payez rien.',
    howTitle: 'Comment ça se passe',
    steps: [
      { title: 'On note le départ', body: 'Vous recevez votre Coohosty Score. Ensemble, nous inscrivons vos revenus de l’an dernier dans le contrat.' },
      { title: 'On corrige en 7 jours', body: 'Titre, description, ordre des photos, prix, durées minimales et réglages. Vous pouvez refuser une modification.' },
      { title: 'On mesure 3 mois', body: 'Nous ajustons vos prix chaque semaine. Vous recevez un point écrit chaque mois.' },
      { title: 'On fait le compte', body: 'Vous recevez le calcul détaillé et une seule facture, uniquement si votre revenu a monté.' },
    ],
    baseTitle: 'Un point de départ juste', baseIntro: 'Nous comparons chaque mois avec le même mois de l’an dernier, puis nous corrigeons deux choses.',
    rules: [
      { title: 'Le marché', body: 'Si tout Casablanca gagne 10 % de plus, votre revenu de départ monte de 10 %. Nous ne facturons pas une hausse qui profite à toute la ville.' },
      { title: 'Vos nuits bloquées', body: 'Si vous gardez le logement pour vous pendant une semaine, votre revenu de départ baisse aussi.' },
    ],
    tableTitle: 'Un exemple sur 3 mois', month: 'Mois', before: 'An dernier', nights: 'Nuits ouvertes', market: 'Marché', ref: 'Départ corrigé', real: 'Revenu réel', total: 'Total',
    result: 'Revenu ajouté : {added}. Vous nous payez {fee} et vous gardez {kept} de plus.', tableNote: 'Chiffres inventés, en MAD, pour montrer la méthode.',
    fitTitle: 'Est-ce pour vous ?',
    yesTitle: 'Oui, si', yes: ['votre logement est à Casablanca', 'il était déjà loué aux mêmes mois l’an dernier', 'vous pouvez partager votre relevé de revenus Airbnb', 'vous gérez l’accueil et le ménage'],
    noTitle: 'Pas encore, si', no: ['votre annonce est nouvelle', 'votre logement ferme pendant la mesure', 'vous voulez déléguer aussi l’accueil et le ménage : choisissez COHOST à 20 %'],
    faqTitle: 'Vos questions',
    faq: [
      { title: 'Est-ce que vous garantissez une hausse ?', body: 'Non. Personne ne peut garantir un revenu Airbnb. Nous garantissons seulement que vous ne payez pas de commission sans hausse.' },
      { title: 'Y a-t-il d’autres frais ?', body: 'Non, pas pour notre travail. Une dépense extérieure, comme un photographe, se fait seulement avec votre accord écrit.' },
      { title: 'Dois-je donner mon mot de passe Airbnb ?', body: 'Non, jamais. Vous nous ajoutez comme co-hôte et vous pouvez retirer cet accès quand vous voulez. Airbnb continue de vous payer directement.' },
      { title: 'Et si je veux arrêter ?', body: 'Vous nous prévenez 15 jours avant. Le calcul porte alors sur les mois complets déjà mesurés.' },
      { title: 'Allez-vous publier mes chiffres ?', body: 'Seulement si vous l’acceptez. Vous choisissez dans le contrat ce que nous pouvons montrer, et vous pouvez changer d’avis.' },
    ],
  },
  en: {
    metaTitle: 'Pay on results: 30% of added revenue | COOHOSTY',
    metaDescription: 'In Casablanca, COOHOSTY improves your Airbnb listing and prices. You pay 30% of the added revenue, and nothing if your revenue does not rise.',
    link: 'Casablanca: pay on results', linkHint: '30% of added revenue, nothing without an increase.',
    kicker: 'Pilot offer in Casablanca', title: 'Only pay for what we add.',
    intro: 'We improve your Airbnb listing and your prices. If your revenue rises, you pay us 30% of the increase. If it does not, you pay nothing.',
    cta: 'Ask for a place', score: 'See my free score', places: '3 homes to start with',
    message: 'Hello COOHOSTY, I am interested in the “pay on results” offer in Casablanca. Here is the link to my listing: ',
    calcTitle: 'Do the maths', reference: 'Your starting monthly revenue', after: 'Your monthly revenue after', added: 'Added revenue', share: 'You pay us (30%)', kept: 'You keep, on top',
    calcNote: 'A simulation with your own figures. It is not a promise of revenue.', nothing: 'No increase: you pay nothing.',
    howTitle: 'How it works',
    steps: [
      { title: 'We record the start', body: 'You receive your Coohosty Score. Together we write last year’s revenue into the contract.' },
      { title: 'We fix it in 7 days', body: 'Title, description, photo order, prices, minimum stays and settings. You can refuse any change.' },
      { title: 'We measure for 3 months', body: 'We adjust your prices every week. You get a written update every month.' },
      { title: 'We settle up', body: 'You receive the detailed calculation and a single invoice, only if your revenue has risen.' },
    ],
    baseTitle: 'A fair starting point', baseIntro: 'We compare each month with the same month last year, then correct two things.',
    rules: [
      { title: 'The market', body: 'If all of Casablanca earns 10% more, your starting revenue goes up by 10%. We do not charge for a rise the whole city enjoys.' },
      { title: 'Your blocked nights', body: 'If you keep the home for yourself for a week, your starting revenue goes down too.' },
    ],
    tableTitle: 'A 3-month example', month: 'Month', before: 'Last year', nights: 'Open nights', market: 'Market', ref: 'Corrected start', real: 'Actual revenue', total: 'Total',
    result: 'Added revenue: {added}. You pay us {fee} and keep {kept} more.', tableNote: 'Invented figures, in MAD, to show the method.',
    fitTitle: 'Is it for you?',
    yesTitle: 'Yes, if', yes: ['your home is in Casablanca', 'it was already rented in the same months last year', 'you can share your Airbnb earnings report', 'you handle check-in and cleaning'],
    noTitle: 'Not yet, if', no: ['your listing is new', 'your home will close during the measurement', 'you also want to hand over check-in and cleaning: choose COHOST at 20%'],
    faqTitle: 'Your questions',
    faq: [
      { title: 'Do you guarantee an increase?', body: 'No. Nobody can guarantee Airbnb revenue. We only guarantee that you pay no commission without an increase.' },
      { title: 'Are there other fees?', body: 'Not for our work. An outside cost, such as a photographer, only happens with your written agreement.' },
      { title: 'Do I have to give you my Airbnb password?', body: 'No, never. You add us as a co-host and can remove that access whenever you like. Airbnb keeps paying you directly.' },
      { title: 'What if I want to stop?', body: 'You tell us 15 days ahead. The calculation then covers the full months already measured.' },
      { title: 'Will you publish my figures?', body: 'Only if you agree. You choose in the contract what we may show, and you can change your mind.' },
    ],
  },
  ar: {
    metaTitle: 'ادفع حسب النتيجة: 30% من الدخل المضاف | COOHOSTY',
    metaDescription: 'في الدار البيضاء، تحسّن COOHOSTY إعلانك على Airbnb وأسعارك. تدفع 30% من الدخل المضاف، ولا تدفع شيئًا إذا لم يرتفع دخلك.',
    link: 'الدار البيضاء: ادفع حسب النتيجة', linkHint: '30% من الدخل المضاف، ولا شيء دون زيادة.',
    kicker: 'عرض تجريبي في الدار البيضاء', title: 'ادفع فقط مقابل ما نضيفه.',
    intro: 'نحسّن إعلانك على Airbnb وأسعارك. إذا ارتفع دخلك، تدفع لنا 30% من الزيادة. وإذا لم يرتفع، لا تدفع شيئًا.',
    cta: 'اطلب مكانك', score: 'اعرف تقييمك مجانًا', places: '3 مساكن للبداية',
    message: 'مرحبًا COOHOSTY، يهمني عرض «الدفع حسب النتيجة» في الدار البيضاء. هذا رابط إعلاني: ',
    calcTitle: 'احسب بنفسك', reference: 'دخلك الشهري عند البداية', after: 'دخلك الشهري بعد التحسين', added: 'الدخل المضاف', share: 'تدفع لنا (30%)', kept: 'يبقى لك إضافةً',
    calcNote: 'محاكاة بأرقامك أنت، وليست وعدًا بدخل معيّن.', nothing: 'لا زيادة: لا تدفع شيئًا.',
    howTitle: 'كيف يعمل العرض',
    steps: [
      { title: 'نسجّل نقطة البداية', body: 'تحصل على Coohosty Score. ونكتب معًا دخل السنة الماضية في العقد.' },
      { title: 'نصحّح خلال 7 أيام', body: 'العنوان والوصف وترتيب الصور والأسعار والحد الأدنى للإقامة والإعدادات. يمكنك رفض أي تعديل.' },
      { title: 'نقيس لمدة 3 أشهر', body: 'نعدّل أسعارك كل أسبوع. وتتلقى ملخصًا مكتوبًا كل شهر.' },
      { title: 'نحسب النتيجة', body: 'تتلقى الحساب المفصّل وفاتورة واحدة، فقط إذا ارتفع دخلك.' },
    ],
    baseTitle: 'نقطة بداية عادلة', baseIntro: 'نقارن كل شهر بالشهر نفسه من السنة الماضية، ثم نصحّح أمرين.',
    rules: [
      { title: 'السوق', body: 'إذا ارتفع الدخل في الدار البيضاء كلها بنسبة 10%، ترتفع نقطة بدايتك بنسبة 10%. لا نحاسبك على زيادة استفادت منها المدينة كلها.' },
      { title: 'الليالي التي تحجزها لنفسك', body: 'إذا احتفظت بالمسكن لنفسك لمدة أسبوع، تنخفض نقطة بدايتك أيضًا.' },
    ],
    tableTitle: 'مثال على 3 أشهر', month: 'الشهر', before: 'السنة الماضية', nights: 'الليالي المفتوحة', market: 'السوق', ref: 'البداية المصحّحة', real: 'الدخل الفعلي', total: 'المجموع',
    result: 'الدخل المضاف: {added}. تدفع لنا {fee} ويبقى لك {kept} إضافية.', tableNote: 'أرقام افتراضية بالدرهم لشرح الطريقة.',
    fitTitle: 'هل يناسبك هذا العرض؟',
    yesTitle: 'نعم، إذا', yes: ['كان مسكنك في الدار البيضاء', 'كان مؤجَّرًا في الأشهر نفسها من السنة الماضية', 'كان بإمكانك مشاركة كشف أرباحك على Airbnb', 'كنت تتولى الاستقبال والتنظيف'],
    noTitle: 'ليس بعد، إذا', no: ['كان إعلانك جديدًا', 'كان مسكنك سيُغلق خلال فترة القياس', 'كنت تريد تفويض الاستقبال والتنظيف أيضًا: اختر COHOST بنسبة 20%'],
    faqTitle: 'أسئلتك',
    faq: [
      { title: 'هل تضمنون زيادة؟', body: 'لا. لا أحد يستطيع ضمان دخل على Airbnb. نضمن فقط ألا تدفع أي عمولة دون زيادة.' },
      { title: 'هل توجد رسوم أخرى؟', body: 'لا، ليس مقابل عملنا. أي مصروف خارجي، مثل المصوّر، لا يتم إلا بموافقتك المكتوبة.' },
      { title: 'هل يجب أن أعطيكم كلمة مرور Airbnb؟', body: 'لا، أبدًا. تضيفنا كمضيف مشارك ويمكنك إزالة هذا الوصول متى شئت. ويستمر Airbnb في الدفع لك مباشرة.' },
      { title: 'ماذا لو أردت التوقف؟', body: 'تخبرنا قبل 15 يومًا. ويشمل الحساب حينها الأشهر الكاملة التي قيست.' },
      { title: 'هل ستنشرون أرقامي؟', body: 'فقط إذا وافقت. تختار في العقد ما يمكننا عرضه، ويمكنك تغيير رأيك.' },
    ],
  },
};
