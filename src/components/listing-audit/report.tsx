import { comparisonText, marketConfidence } from '@/lib/listing-market';
import type { ReactNode } from 'react';
import { launchPrice, needsLaunchPrice, priceSteps, totalMadGain, type ListingAudit } from '@/lib/listing-audit';
import { priceLabsSettings } from '@/lib/pricelabs';
import { CopyButton } from './copy-button';
import styles from './report.module.css';

// Rapport complet de l'audit d'annonce, en français (comme le contenu préparé par Claude),
// aux couleurs de COOHOSTY. Le même composant sert à la page du propriétaire, au PDF et à l'admin.
const money = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} MAD`;
const levelText = { ok: 'Bon', mid: 'À améliorer', ko: 'À corriger', unknown: 'Non visible' } as const;
const share = { ok: 1, mid: 0.5, ko: 0, unknown: 0 } as const;
const pts = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const RING = 2 * Math.PI * 96;

type Criterion = ListingAudit['criteria'][number];
const earned = (item: Criterion) => item.points * share[item.level];
const criterionScore = (item?: Criterion) => item ? (item.level === 'unknown' ? `— /${item.points}` : `${pts(earned(item))}/${item.points}`) : null;

/** Met en avant les passages « [à confirmer] » d'un texte proposé. */
function Highlighted({ text }: { text: string }) {
  return <>{text.split(/(\[[^\]]+\])/).map((part, index) => part.startsWith('[') && part.endsWith(']') ? <mark key={index}>{part}</mark> : part)}</>;
}

export function ListingAuditReport({ audit, order, actions }: { audit: ListingAudit; order: string; actions?: ReactNode }) {
  const { listing, market, ai } = audit;
  const byId = new Map(audit.criteria.map(item => [item.id, item]));
  const yearRound = ai.titles.filter(title => !title.season || title.season === 'annee');
  const titles = [...yearRound.filter(title => title.lang === 'fr'), ...yearRound.filter(title => title.lang === 'en'), ...ai.titles.filter(title => title.season === 'ete'), ...ai.titles.filter(title => title.season === 'hiver')];
  const seasonLabel = { annee: '', ete: 'Été · ', hiver: 'Hiver · ' } as const;
  const score = audit.score ?? 0;
  const rated = audit.criteria.filter(item => item.level !== 'unknown').length;
  const steps = market.pricing ? priceSteps(listing.nightlyPrice, market.pricing.base) : null;
  const launch = market.pricing ? launchPrice(market.pricing.launch, listing.nightlyPrice) : { price: 0, keepCurrent: false };
  const totalGain = totalMadGain(audit.fixes);
  const sectionPill = (id: string, label: string) => { const value = criterionScore(byId.get(id)); return value ? <span className={styles.pill}>{label} : {value} · {levelText[byId.get(id)!.level]}</span> : null; };

  return <article className={styles.report}>
    <header className={styles.hero}>
      <div className={styles.heroTop}><strong>COOHOSTY</strong><span>Rapport confidentiel · Commande {order} · {new Date(audit.createdAt).toLocaleDateString('fr-FR')}</span></div>
      <div className={styles.heroMain}>
        <div>
          <div className={styles.eyebrow}>COOHOSTY SCORE · {listing.platform.toUpperCase()}</div>
          <h2>{listing.title}</h2>
          <p className={styles.heroMeta}>{listing.type} · {listing.bedrooms} chambre{listing.bedrooms > 1 ? 's' : ''} · {listing.city}{listing.areaName ? `, ${listing.areaName}` : ''}</p>
          <p className={styles.summary}>{ai.summary}</p>
          <div className={styles.heroActions}>{actions}<a className={styles.ghost} href={listing.url} target="_blank" rel="noopener noreferrer">Voir l’annonce</a></div>
        </div>
        <div className={styles.gauge}>
          <div className={styles.ring}>
            <svg width="220" height="220" viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="96" fill="none" stroke="#2e2822" strokeWidth="12"/><circle cx="110" cy="110" r="96" fill="none" stroke="#ff852b" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(RING * score / 100).toFixed(1)} ${RING.toFixed(1)}`} transform="rotate(-90 110 110)"/></svg>
            <div className={styles.ringValue}><strong>{audit.score ?? '—'}</strong><span>sur 100</span></div>
          </div>
          <div className={styles.verdictBox}>
            <small>VERDICT</small>
            <strong>{audit.verdict || 'Note impossible : informations insuffisantes'}</strong>
            <span>{rated} critères sur {audit.criteria.length} notés{rated < audit.criteria.length && ' · note provisoire'}</span>
            {audit.photosChecked !== undefined && <span>{audit.photosChecked} photos de galerie analysées</span>}
            <span>{audit.fixes.length} correction{audit.fixes.length > 1 ? 's' : ''} à faire</span>
          </div>
        </div>
      </div>
      <div className={styles.kpis}>
        <div><small>CORRECTIONS</small><strong>{audit.fixes.length}</strong><span>de la plus utile à la moins utile</span></div>
        {market.scenarios && <div><small>REVENU POSSIBLE</small><strong>{(Math.round(market.scenarios.low / 100) * 100).toLocaleString('fr-FR')} – {(Math.round(market.scenarios.high / 100) * 100).toLocaleString('fr-FR')}</strong><span>MAD par mois</span></div>}
        {listing.nightlyPrice !== null && <div><small>PRIX ACTUEL</small><strong>{money(listing.nightlyPrice)}</strong><span>par nuit</span></div>}
        {market.pricing && <div><small>PRIX DE BASE CONSEILLÉ</small><strong>{money(market.pricing.base)}</strong><span>repère à comparer au tarif actuel</span></div>}
      </div>
    </header>

    {(ai.strengths.length > 0 || audit.fixes.length > 0) && <section className={styles.wrap}>
      <div className={styles.head}><div><small>01 · PLAN D’ACTION</small><h3>Corrections, de la plus importante à la moins importante</h3></div></div>
      {audit.fixes.length ? <div className={styles.fixes}>{audit.fixes.map((fix, index) => <div className={styles.fix} key={fix.id}><span className={styles.fixNumber}>{index + 1}</span><div><strong>{fix.label}</strong><p>{fix.fix}</p>{fix.mad && fix.mad.high > 0 && <p className={styles.note}>Potentiel indicatif : +{fix.mad.low.toLocaleString('fr-FR')} à +{fix.mad.high.toLocaleString('fr-FR')} MAD par mois</p>}</div><span className={styles.gain}>+{pts(fix.gain)} pts</span></div>)}</div> : <p className={styles.note}>Aucune correction importante : l’annonce est déjà bien préparée.</p>}
      {totalGain && totalGain.high > 0 && <p className={styles.note}>Potentiel total indicatif : +{totalGain.low.toLocaleString('fr-FR')} à +{totalGain.high.toLocaleString('fr-FR')} MAD par mois. {market.rates ? 'Simulation plafonnée à 30 % du scénario de référence, répartie selon les points perdus avec un objectif de 60 % d’occupation. Aucun effet individuel mesuré ou garanti.' : 'Estimation COOHOSTY sans garantie.'}</p>}
      {ai.strengths.length > 0 && <><p className={styles.note} style={{ fontWeight: 600, color: '#171717' }}>Vos points forts</p><ul className={styles.list}>{ai.strengths.map(item => <li key={item}>{item}</li>)}</ul></>}
    </section>}

    <section className={styles.wrap}>
      <div className={styles.head}><div><small>02 · DIAGNOSTIC</small><h3>Le détail des {audit.criteria.length} critères</h3></div><span className={styles.note}>Points obtenus / points possibles</span></div>
      <div className={styles.tiles}>
        {audit.criteria.map(item => <div className={styles.tile} key={item.id}>
          <div className={styles.tileTop}><strong>{item.label}</strong><span className={`${styles.level} ${styles[item.level]}`}>{levelText[item.level]}</span></div>
          <div className={styles.bar}><span><span style={{ width: `${Math.round(earned(item) / item.points * 100)}%` }}/></span><span>{criterionScore(item)}</span></div>
          <p>{item.observation || '—'}</p>
        </div>)}
        <div className={`${styles.tile} ${styles.tileDark}`}><small>NON VISIBLE ?</small><p>« Non visible » : le critère n’apparaît pas dans les captures envoyées ; il n’est pas compté dans la note. Envoyez ces captures pour une note plus précise.</p></div>
      </div>
    </section>

    <section className={styles.wrap}>
      <div className={styles.head}><div><small>03 · TITRE</small><h3>Nouveaux titres</h3></div>{sectionPill('title', 'Titre actuel')}</div>
      <div className={styles.titles}>
        <div className={styles.titleOld}><span>{listing.title}</span><span>ACTUEL · {listing.title.length}/50</span></div>
        {titles.map((title, index) => <div className={styles.titleRow} key={index}>
          <span className={styles.lang}>{title.lang.toUpperCase()}</span>
          <span className={styles.titleText}>{title.text}</span>
          <span className={styles.count}>{title.season ? seasonLabel[title.season] : ''}{title.text.length} / 50 caractères<span><span style={{ width: `${Math.min(100, title.text.length * 2)}%` }}/></span></span>
          <CopyButton text={title.text}/>
        </div>)}
      </div>
    </section>

    <section className={styles.wrap}>
      <div className={styles.head}><div><small>04 · DESCRIPTION</small><h3>Nouvelle description, prête à coller</h3></div>{sectionPill('description', 'Description actuelle')}</div>
      <div className={styles.descs}>
        <div className={styles.desc}><div className={styles.descTop}><span>FRANÇAIS</span><span>{ai.descriptionFr.length} caractères</span></div><p><Highlighted text={ai.descriptionFr}/></p><CopyButton text={ai.descriptionFr} label="Copier la description"/></div>
        <div className={styles.desc}><div className={styles.descTop}><span>ANGLAIS</span><span>{ai.descriptionEn.length} caractères</span></div><p><Highlighted text={ai.descriptionEn}/></p><CopyButton text={ai.descriptionEn} label="Copy the description"/></div>
      </div>
      {/\[à confirmer\]|\[to confirm\]/i.test(ai.descriptionFr + ai.descriptionEn) && <p className={styles.note}>Remplacez chaque passage surligné « [à confirmer] » par la bonne information avant de publier.</p>}
    </section>

    <section className={styles.wrap}>
      <div className={styles.head}><div><small>05 · PHOTOS</small><h3>Plan photo, dans l’ordre</h3></div>{sectionPill('photos', 'Photos actuelles')}</div>
      <div className={styles.shots}>{ai.photoPlan.map((item, index) => <div className={`${styles.shot} ${index === 0 ? styles.shotFirst : ''}`} key={item}><div className={styles.shotTop}><strong>{String(index + 1).padStart(2, '0')}</strong>{index === 0 && <span>COUVERTURE</span>}</div><p>{item}</p></div>)}</div>
      {ai.amenitiesToAdd.length > 0 && <><div className={styles.head} style={{ marginTop: 12 }}><div><small>ÉQUIPEMENTS</small><h3>À cocher ou à ajouter</h3></div>{sectionPill('amenities', 'Équipements')}</div><ul className={styles.list}>{ai.amenitiesToAdd.map(item => <li key={item}>{item}</li>)}</ul></>}
    </section>

    <section className={styles.wrap}>
      <div className={styles.price}>
        <div className={styles.head}><div><small>06 · PRIX</small><h3>Votre prix, palier par palier</h3></div></div>
        {market.comparison && <p className={styles.note}><strong>{({ high: 'Confiance élevée', moderate: 'Confiance modérée', indicative: 'Estimation indicative' })[marketConfidence(market.comparison)]}. </strong>{comparisonText(market.comparison)}</p>}
        <p>{ai.pricingAdvice}</p>
        {market.pricing && <>
          {steps && listing.nightlyPrice !== null && <><p>Montée conseillée par paliers, toutes les 2 semaines si le calendrier continue de se remplir (sinon, restez au palier précédent) :</p>
            <div className={styles.steps}>{[listing.nightlyPrice, ...steps].map((price, index) => <div key={index}><span>{index === 0 ? 'Aujourd’hui' : `+${index * 2} semaines`}</span><strong>{money(price)}</strong></div>)}</div></>}
          <div className={styles.numbers}><div><span>Prix de base</span><strong>{money(market.pricing.base)}</strong></div><div><span>Prix plancher</span><strong>{money(market.pricing.min)}</strong></div><div><span>Week-end</span><strong>{money(market.pricing.weekend)}</strong></div><div><span>Forte demande, au plus</span><strong>{money(market.pricing.max)}</strong></div></div>
          {needsLaunchPrice(listing.reviews) && (launch.keepCurrent ? <p>Votre prix actuel sert de prix de lancement : gardez <strong style={{ color: 'white' }}>{money(launch.price)}</strong> par nuit jusqu’aux 5 premiers avis.</p> : <p>Prix de lancement conseillé pour obtenir les premiers avis : <strong style={{ color: 'white' }}>{money(launch.price)}</strong> par nuit.</p>)}
        </>}
      </div>
      {market.pricing && <div className="table-scroll"><table className={styles.table}><thead><tr><th>Mois</th><th>Prix conseillé par nuit</th><th>Saison</th></tr></thead><tbody>{market.pricing.months.map(month => <tr key={month.month}><td>{month.month}</td><td>{money(month.price)}</td><td>{month.low ? 'Basse' : 'Normale ou haute'}</td></tr>)}</tbody></table></div>}
      {market.pricing && <>
        <div className={styles.head} style={{ marginTop: 12 }}><div><small>PRICELABS</small><h3>Réglages PriceLabs recommandés</h3></div></div>
        <div className="table-scroll"><table className={styles.table}><thead><tr><th>Réglage</th><th>Valeur conseillée</th><th>Pourquoi</th></tr></thead><tbody>{priceLabsSettings({ pricing: market.pricing, city: market.city, launch: needsLaunchPrice(listing.reviews) ? launch : null }).map(row => <tr key={row.setting}><td>{row.setting}</td><td><strong>{row.value}</strong></td><td>{row.why}</td></tr>)}</tbody></table></div>
        <p className={styles.note}>Point de départ à revoir après 30 jours selon vos réservations. Sans PriceLabs, appliquez les mêmes prix de base, prix minimum et remises dans la tarification d’Airbnb. COOHOSTY n’a aucun lien commercial avec PriceLabs.</p>
      </>}
    </section>

    {market.scenarios && <section className={`${styles.wrap} ${styles.light}`}>
      <div className={styles.head}><div><small>07 · REVENUS</small><h3>Revenus possibles</h3></div></div>
      <div className={styles.numbers}><div><span>Prudent</span><strong>{money(market.scenarios.low)}</strong></div><div><span>{market.rates ? 'Référence' : 'Typique du quartier'}</span><strong>{money(market.scenarios.mid)}</strong></div><div><span>{market.rates ? 'Borne haute observée' : 'Annonce bien gérée'}</span><strong>{money(market.scenarios.high)}</strong></div></div>
      <p className={styles.note}>Par mois, réservations brutes avant frais de plateforme, ménage et charges. {market.scenarios.method}</p>
      {market.rates && listing.nightlyPrice && market.pricing && <p className={styles.note}>Au tarif saisi de {money(listing.nightlyPrice)}, il faudrait environ {Math.ceil(market.scenarios.mid / listing.nightlyPrice)} nuits réservées pour atteindre le scénario de référence{market.scenarios.mid / listing.nightlyPrice > 31 ? ' (impossible sur un seul mois)' : ''}. Une hausse de tarif peut réduire la demande.</p>}
      {market.months && <div className="table-scroll"><table className={styles.table}><thead><tr><th>Mois</th><th>Revenu estimé</th><th>Occupation du marché</th></tr></thead><tbody>{market.months.map(month => <tr key={month.month}><td>{month.month}</td><td>{money(month.revenue)}</td><td>{month.occupancy.toLocaleString('fr-FR')} %</td></tr>)}</tbody></table></div>}
    </section>}

    {ai.visibilityActions.length > 0 && <section className={styles.wrap}>
      <div className={styles.head}><div><small>08 · VISIBILITÉ</small><h3>Pour remonter dans les résultats</h3></div></div>
      <ul className={styles.list}>{ai.visibilityActions.map(item => <li key={item}>{item}</li>)}</ul>
      <p className={styles.note}>Aucune plateforme ne permet de garantir une place sur la première page : ces actions augmentent vos chances.</p>
      {ai.seasonalPlan && ai.seasonalPlan.length > 0 && <>
        <p className={styles.note}><strong>Selon la saison</strong> : changez le titre et la première phrase de la description au début de chaque période.</p>
        <ul className={styles.list}>{ai.seasonalPlan.map(item => <li key={item}>{item}</li>)}</ul>
      </>}
    </section>}

    <section className={styles.wrap}>
      <div className={styles.next}>
        <h3>Et maintenant ?</h3>
        <p>Vous pouvez appliquer ces corrections vous-même. Si vous préférez que COOHOSTY s’en occupe et gère votre logement, les 490 MAD de cet audit sont déduits de votre première commission.</p>
        <p className={styles.note}>Audit préparé à partir du texte et des captures envoyés, puis des données de marché AirROI et Airbtics utilisées par COOHOSTY.</p>
      </div>
    </section>
  </article>;
}
