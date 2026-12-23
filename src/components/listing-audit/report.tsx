import type { ReactNode } from 'react';
import { ArrowRight, Check, MessageCircle, Plus } from 'lucide-react';
import { site } from '@/config/site';
import { levelPoints } from '@/lib/audit-tools';
import { comparisonText, marketConfidence } from '@/lib/listing-market';
import { currentRevenue, fixTiming, launchPrice, needsLaunchPrice, priceSteps, projectedScore, REVIEW_LIMIT, totalMadGain, type ListingAudit } from '@/lib/listing-audit';
import { demandSignal } from '@/lib/listing-signals';
import { priceLabsSettings } from '@/lib/pricelabs';
import { CopyButton } from './copy-button';
import { DoneCheck, Tabs } from './report-controls';
import styles from './report.module.css';

// Rapport complet de l'audit d'annonce, en français (comme le contenu préparé par Claude), aux couleurs de COOHOSTY.
// Le même composant sert à la page du propriétaire, au PDF et à l'admin. Il relit aussi les anciens audits enregistrés.
const number = (value: number) => Math.round(value).toLocaleString('fr-FR');
const money = (value: number) => `${number(value)} MAD`;
const hundred = (value: number) => Math.round(value / 100) * 100;
const levelText = { ok: 'Bon', mid: 'À améliorer', ko: 'À corriger', unknown: 'Non visible' } as const;
const pts = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const RING = 2 * Math.PI * 96;
const stages = [
  { id: 'today', title: 'Aujourd’hui', hint: 'Depuis l’application de votre plateforme' },
  { id: 'week', title: 'Cette semaine', hint: 'Une visite du logement suffit' },
  { id: 'month', title: 'Ce mois-ci', hint: 'Séjour après séjour' },
] as const;

type Criterion = ListingAudit['criteria'][number];
const share = (item: Criterion) => item.level === 'unknown' ? 0 : levelPoints(item.level, item.measured);

/** Met en avant les passages entre crochets, à compléter par le propriétaire. */
function Highlighted({ text }: { text: string }) {
  return <>{text.split(/(\[[^\]]+\])/).map((part, index) => part.startsWith('[') && part.endsWith(']') ? <mark key={index}>{part}</mark> : part)}</>;
}
function Heading({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return <div className={styles.head}><div><small>{label}</small><h3>{title}</h3></div>{children}</div>;
}
function Bars({ rows }: { rows: { label: string; hint?: string; value: number; main?: boolean }[] }) {
  const max = Math.max(...rows.map(row => row.value), 1);
  return <ul className={styles.bars}>{rows.map(row => <li key={row.label} data-main={row.main || undefined}>
    <span className={styles.barLabel}><strong>{row.label}</strong>{row.hint && <small>{row.hint}</small>}</span>
    <span className={styles.barTrack}><i style={{ width: `${Math.max(2, row.value / max * 100)}%` }}/></span>
    <b>{number(hundred(row.value))}</b>
  </li>)}</ul>;
}

export function ListingAuditReport({ audit, order, actions }: { audit: ListingAudit; order: string; actions?: ReactNode }) {
  const { listing, market, ai } = audit;
  const key = `a${Date.parse(audit.createdAt) || 0}`;
  const casablanca = market.city === 'Casablanca';
  const yearRound = ai.titles.filter(title => !title.season || title.season === 'annee');
  const french = yearRound.filter(title => title.lang === 'fr');
  const best = french[0] ?? yearRound[0];
  const otherTitles = [
    ...french.slice(1).map(title => ({ ...title, tag: 'Français' })), ...yearRound.filter(title => title.lang === 'en' && title !== best).map(title => ({ ...title, tag: 'Anglais' })),
    ...ai.titles.filter(title => title.season === 'ete').map(title => ({ ...title, tag: 'Été' })), ...ai.titles.filter(title => title.season === 'hiver').map(title => ({ ...title, tag: 'Hiver' })),
  ];
  const rated = audit.criteria.filter(item => item.level !== 'unknown');
  const unknown = audit.criteria.filter(item => item.level === 'unknown');
  const steps = market.pricing ? priceSteps(listing.nightlyPrice, market.pricing.base) : null;
  const launching = needsLaunchPrice(listing.reviews);
  const launch = market.pricing ? launchPrice(market.pricing.launch, listing.nightlyPrice) : null;
  const totalGain = totalMadGain(audit.fixes);
  const current = currentRevenue(listing);
  const demand = demandSignal(listing.bookedNights);
  const place = `${listing.city}${listing.areaName ? `, ${listing.areaName}` : ''}`;
  const size = listing.bedrooms === 0 ? 'studio' : `${listing.bedrooms} chambre${listing.bedrooms > 1 ? 's' : ''}`;

  const groups = stages.map(stage => ({ ...stage, fixes: audit.fixes.filter(fix => (fixTiming[fix.id] ?? 'week') === stage.id) })).filter(group => group.fixes.length);
  const reached = groups.map((_, index) => projectedScore(audit, groups.slice(0, index + 1).flatMap(group => group.fixes.map(fix => fix.id))));

  const revenue = market.scenarios ? [
    ...(current !== null ? [{ label: 'Vous', hint: `${listing.bookedNights} nuits sur 30 jours, au prix indiqué`, value: current, main: true }] : []),
    { label: 'Prudent', hint: market.rates ? `${pts(market.rates.low)} % d’occupation` : undefined, value: market.scenarios.low },
    { label: 'Référence', hint: market.rates ? `${pts(market.rates.typical)} % d’occupation` : undefined, value: market.scenarios.mid },
    ...(market.top ? [{ label: 'Meilleur quart', hint: market.top.occupancy ? `${market.top.occupancy} % d’occupation ou plus` : 'des annonces de la ville', value: market.top.revenue }]
      : market.scenarios.high > market.scenarios.mid ? [{ label: 'Haut de fourchette', value: market.scenarios.high }] : []),
  ] : [];
  const gap = current !== null && market.scenarios ? market.scenarios.mid - current : null;
  const year = casablanca && market.pricing && market.months ? market.pricing.months.map((month, index) => ({ month: month.month, price: month.price, revenue: market.months![index].revenue })) : null;
  const yearMax = year ? Math.max(...year.map(month => month.revenue)) : 1;
  const whatsapp = `${site.whatsapp}?text=${encodeURIComponent(`Bonjour COOHOSTY, j’ai reçu mon audit ${order} (${audit.score ?? '—'}/100). Je veux que vous appliquiez les corrections : comment vous ajouter comme co-hôte ?`)}`;

  const nav = [
    ['plan', 'Plan d’action'], ['note', 'Note'], ...(best ? [['titre', 'Titre']] : []), ['texte', 'Description'], ['photos', 'Photos'],
    ...(market.pricing || ai.pricingAdvice ? [['prix', 'Prix']] : []), ...(revenue.length ? [['revenus', 'Revenus']] : []),
  ];

  return <article className={styles.report}>
    <header className={styles.hero}>
      <div className={styles.heroTop}><strong>COOHOSTY SCORE</strong><span>Commande {order} · {new Date(audit.createdAt).toLocaleDateString('fr-FR')}</span></div>
      <div className={styles.heroMain}>
        <div className={styles.ring}>
          <svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="96"/><circle cx="110" cy="110" r="96" className={styles.ringValueLine} strokeDasharray={`${(RING * (audit.score ?? 0) / 100).toFixed(1)} ${RING.toFixed(1)}`}/></svg>
          <div><strong>{audit.score ?? '—'}</strong><span>sur 100</span></div>
        </div>
        <div className={styles.heroText}>
          <p className={styles.verdict}>{audit.verdict || 'Note impossible : informations insuffisantes'}</p>
          <h2>{listing.title}</h2>
          <p className={styles.heroMeta}>{listing.type} · {size} · {place} · {listing.platform}</p>
          <p className={styles.summary}>{ai.summary}</p>
          {audit.reviewLimit && <p className={styles.summary}>Note plafonnée à {REVIEW_LIMIT} : les avis signalent des problèmes dans le logement. Corrigez-les d’abord, la note remontera avec les nouveaux avis.</p>}
        </div>
      </div>
      <dl className={styles.kpis}>
        {totalGain && totalGain.high > 0 && <div data-accent><dt>Potentiel estimé</dt><dd>+{number(totalGain.low)} à +{number(totalGain.high)}</dd><dd>MAD par mois, toutes corrections faites</dd></div>}
        {current !== null ? <div><dt>Vos 30 derniers jours</dt><dd>{money(current)}</dd><dd>{listing.bookedNights} nuits réservées</dd></div>
          : market.scenarios && <div><dt>Revenu de référence</dt><dd>{money(hundred(market.scenarios.mid))}</dd><dd>par mois, logement comparable</dd></div>}
        {market.pricing && <div><dt>Prix par nuit</dt><dd>{listing.nightlyPrice !== null && <>{number(listing.nightlyPrice)} <ArrowRight size={17} aria-label="puis"/> </>}{money(market.pricing.base)}</dd><dd>{listing.nightlyPrice !== null ? 'actuel, puis repère du marché' : 'repère du marché'}</dd></div>}
        <div><dt>Critères notés</dt><dd>{rated.length} sur {audit.criteria.length}</dd><dd>{audit.photosChecked ? `${audit.photosChecked} photos analysées` : rated.length < audit.criteria.length ? 'note provisoire' : 'note complète'}</dd></div>
      </dl>
      <div className={styles.heroActions}>{actions}<a className={styles.ghost} href={listing.url} target="_blank" rel="noopener noreferrer">Voir l’annonce</a></div>
    </header>

    <nav className={styles.nav} aria-label="Parties du rapport">{nav.map(([id, label]) => <a key={id} href={`#${key}-${id}`}>{label}</a>)}</nav>

    <section className={styles.wrap} id={`${key}-plan`}>
      <Heading label="VOTRE PLAN" title={audit.fixes.length ? 'Quoi faire, et dans quel ordre' : 'Votre annonce est déjà bien préparée'}/>
      {groups.map((group, index) => <div className={styles.stage} key={group.id}>
        <div className={styles.stageTop}><div><h4>{group.title}</h4><span>{group.hint}</span></div>
          {reached[index] !== null && <p className={styles.jump}><span>{index ? reached[index - 1] : audit.score}</span><ArrowRight size={15} aria-label="puis"/><strong>{reached[index]}</strong><small>/100</small></p>}</div>
        <ol className={styles.fixes}>{group.fixes.map(fix => <li className={styles.fix} key={fix.id}>
          <DoneCheck storageKey={`coohosty-${order}-${key}-${fix.id}`} label={fix.label}/>
          <div><strong>{fix.label}</strong><p>{fix.fix}</p></div>
          <span className={styles.gain}><b>+{pts(fix.gain)} pts</b>{fix.mad && fix.mad.high > 0 && <small>jusqu’à +{number(fix.mad.high)} MAD</small>}</span>
        </li>)}</ol>
      </div>)}
      {totalGain && totalGain.high > 0 && <p className={styles.note}>{market.top
        ? 'Potentiel estimé : écart entre le revenu de référence et celui du meilleur quart des annonces, plafonné à 30 % et proportionnel aux points à gagner. L’effet de chaque correction n’est pas mesuré séparément et rien n’est garanti.'
        : 'Potentiel estimé par COOHOSTY, réparti selon les points à gagner. Aucun revenu n’est garanti.'}</p>}
      {ai.strengths.length > 0 && <div className={styles.strengths}><strong>À garder</strong><ul>{ai.strengths.map(item => <li key={item}><Check size={15} aria-hidden="true"/>{item}</li>)}</ul></div>}
    </section>

    <section className={styles.wrap} id={`${key}-note`}>
      <Heading label="VOTRE NOTE" title={`Les ${audit.criteria.length} critères`}/>
      <ul className={styles.criteria}>{[...rated].sort((a, b) => share(a) - share(b) || b.points - a.points).map(item => <li key={item.id}>
        <div className={styles.criterionTop}><strong>{item.label}</strong><span className={`${styles.level} ${styles[item.level]}`}>{levelText[item.level]}</span><b>{pts(Math.round(item.points * share(item) * 10) / 10)}<small>/{item.points}</small></b></div>
        <span className={styles.track} aria-hidden="true"><i className={styles[`fill_${item.level}`]} style={{ width: `${Math.max(3, share(item) * 100)}%` }}/></span>
        <p>{item.observation || '—'}</p>
      </li>)}</ul>
      {unknown.length > 0 && <p className={styles.missing}><strong>Non visibles, donc non comptés :</strong> {unknown.map(item => item.label.toLowerCase()).join(', ')}. Indiquez-les au prochain audit pour une note complète.</p>}
    </section>

    {best && <section className={styles.wrap} id={`${key}-titre`}>
      <Heading label="TITRE" title="Votre titre, avant et après"/>
      <div className={styles.beforeAfter}>
        <div><small>Avant · {listing.title.length} / 50</small><p>{listing.title}</p></div>
        <div data-after><small>Après · {best.text.length} / 50</small><p>{best.text}</p><CopyButton text={best.text}/></div>
      </div>
      {otherTitles.length > 0 && <ul className={styles.titles}>{otherTitles.map(title => <li key={title.text}><span>{title.tag}</span><p>{title.text}<small>{title.text.length} / 50</small></p><CopyButton text={title.text} className={styles.copyLight}/></li>)}</ul>}
    </section>}

    <section className={styles.wrap} id={`${key}-texte`}>
      <Heading label="DESCRIPTION" title="Prête à coller"/>
      <Tabs name="Langue de la description" items={[{ id: `${key}-fr`, label: 'Français', text: ai.descriptionFr }, { id: `${key}-en`, label: 'Anglais', text: ai.descriptionEn }].map(({ id, label, text }) => ({
        id, label, content: <div className={styles.desc}><p lang={label === 'Anglais' ? 'en' : 'fr'}><Highlighted text={text}/></p><div><CopyButton text={text} label="Copier la description"/><small>{text.length} caractères</small></div></div>,
      }))}/>
      {/\[[^\]]+\]/.test(ai.descriptionFr + ai.descriptionEn) && <p className={styles.alert}>Avant de publier, remplacez chaque passage surligné par la bonne information.</p>}
    </section>

    <section className={styles.wrap} id={`${key}-photos`}>
      <Heading label="PHOTOS" title="L’ordre à suivre"/>
      <div className={styles.columns}>
        <ol className={styles.shots}>{ai.photoPlan.map((item, index) => <li key={item}><span>{index + 1}</span><p>{item.replace(/^\s*\d+\s*[.)-]\s*/, '')}{index === 0 && <small>Couverture</small>}</p></li>)}</ol>
        {ai.amenitiesToAdd.length > 0 && <div className={styles.side}><h4>Équipements à cocher ou à ajouter</h4><ul>{ai.amenitiesToAdd.map(item => <li key={item}><Plus size={15} aria-hidden="true"/>{item}</li>)}</ul></div>}
      </div>
    </section>

    {(market.pricing || ai.pricingAdvice) && <section className={styles.wrap} id={`${key}-prix`}>
      <div className={styles.price}>
        <Heading label="PRIX" title={launching && launch?.keepCurrent ? 'Gardez votre prix de lancement' : 'Votre stratégie de prix'}/>
        <p>{ai.pricingAdvice}</p>
        {demand && <p className={styles.demand}><strong>{demand.occupancy} % de remplissage sur 30 jours.</strong> {demand.advice}</p>}
        {market.pricing && <>
          {steps && listing.nightlyPrice !== null && <>
            <ol className={styles.steps}>{[listing.nightlyPrice, ...steps].map((price, index) => <li key={index}><span>{index ? `Palier ${index}` : launching ? 'Jusqu’à 5 avis' : 'Aujourd’hui'}</span><strong>{money(price)}</strong></li>)}</ol>
            <p className={styles.small}>Un palier toutes les 2 semaines, seulement si le calendrier continue de se remplir.</p></>}
          {launching && launch && !launch.keepCurrent && <p>Prix de lancement jusqu’aux 5 premiers avis : <strong>{money(launch.price)}</strong>.</p>}
          <dl className={styles.numbers}><div><dt>Prix de base</dt><dd>{money(market.pricing.base)}</dd></div><div><dt>Minimum</dt><dd>{money(market.pricing.min)}</dd></div><div><dt>Week-end, au plus</dt><dd>{money(market.pricing.weekend)}</dd></div><div><dt>Forte demande, au plus</dt><dd>{money(market.pricing.max)}</dd></div></dl>
        </>}
        {market.comparison && <p className={styles.small}><strong>{({ high: 'Confiance élevée', moderate: 'Confiance modérée', indicative: 'Estimation indicative' })[marketConfidence(market.comparison)]}.</strong> {comparisonText(market.comparison)}</p>}
      </div>
      {market.pricing && <details className={styles.more}><summary>Réglages PriceLabs prêts à recopier</summary>
        <dl className={styles.settings}>{priceLabsSettings({ pricing: market.pricing, city: market.city, launch: launching ? launch : null }).map(row => <div key={row.setting}><dt>{row.setting}</dt><dd><strong>{row.value}</strong><span>{row.why}</span></dd></div>)}</dl>
        <p className={styles.note}>Point de départ à revoir après 30 jours. Sans PriceLabs, utilisez les mêmes prix et remises dans la tarification d’Airbnb. COOHOSTY n’a aucun lien commercial avec PriceLabs.</p>
      </details>}
    </section>}

    {revenue.length > 0 && <section className={styles.wrap} id={`${key}-revenus`}>
      <Heading label="REVENUS" title="Revenus possibles"><span className={styles.unit}>MAD par mois</span></Heading>
      <Bars rows={revenue}/>
      {gap !== null && <p className={styles.demand}>{gap > 0 ? <><strong>Il manque environ {money(hundred(gap))} par mois</strong> pour atteindre le revenu de référence des logements comparables.</> : <><strong>Vous êtes au-dessus du revenu de référence.</strong> L’objectif est de rejoindre le meilleur quart des annonces.</>}</p>}
      {year && <><h4 className={styles.sub}>Mois par mois</h4>
        <ol className={styles.year}>
          <li aria-hidden="true"><span>Mois</span><span/><span>Prix par nuit</span><span>Revenu estimé</span></li>
          {year.map(month => <li key={month.month}><span>{month.month}</span><span className={styles.barTrack}><i style={{ width: `${month.revenue / yearMax * 100}%` }}/></span><span>{money(month.price)}</span><b>{money(hundred(month.revenue))}</b></li>)}
        </ol></>}
      <details className={styles.more}><summary>D’où viennent ces chiffres ?</summary>
        <p className={styles.note}>Réservations brutes, avant frais de plateforme, ménage et charges. {market.scenarios!.method}</p>
        {year && market.top && <p className={styles.note}>Saisons : moyenne sur deux ans (AirROI), pour ne pas compter la CAN de l’hiver 2025-2026 comme un hiver normal.</p>}
      </details>
    </section>}

    {(ai.visibilityActions.length > 0 || Boolean(ai.seasonalPlan?.length)) && <section className={styles.wrap}>
      <Heading label="ENSUITE" title="Garder l’annonce visible toute l’année"/>
      <div className={styles.columns}>
        {Boolean(ai.seasonalPlan?.length) && <div><h4 className={styles.sub}>Selon la saison</h4><ul className={styles.list}>{ai.seasonalPlan!.map(item => <li key={item}>{item}</li>)}</ul></div>}
        {ai.visibilityActions.length > 0 && <div><h4 className={styles.sub}>Dans les résultats</h4><ul className={styles.list}>{ai.visibilityActions.map(item => <li key={item}>{item}</li>)}</ul><p className={styles.note}>Aucune plateforme ne garantit la première page.</p></div>}
      </div>
    </section>}

    <section className={styles.wrap}>
      <div className={styles.next}>
        <div><h3>Nous appliquons ces corrections pour vous</h3>
          <p>C’est compris dans vos 490 MAD : titre, description, ordre des photos, équipements, prix et réglages. Ajoutez COOHOSTY comme co-hôte, sans donner votre mot de passe. Si vous nous confiez ensuite la gestion, les 490 MAD sont déduits de votre première commission.</p></div>
        <a href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true"/>Lancer les corrections sur WhatsApp</a>
      </div>
      <p className={styles.note}>Rapport confidentiel, préparé à partir de votre annonce et des données AirROI, Airbtics et du relevé COOHOSTY.</p>
    </section>
  </article>;
}
