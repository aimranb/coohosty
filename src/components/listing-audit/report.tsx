import { needsLaunchPrice, priceSteps, type ListingAudit } from '@/lib/listing-audit';
import styles from './listing-audit.module.css';

// Rapport complet de l'audit d'annonce, en français (comme le contenu préparé par Claude).
const money = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} MAD`;
const levelText = { ok: 'Bon', mid: 'À améliorer', ko: 'À corriger', unknown: 'Non visible' } as const;

export function ListingAuditReport({ audit, order }: { audit: ListingAudit; order: string }) {
  const { listing, market, ai } = audit;
  const titlesFr = ai.titles.filter(title => title.lang === 'fr'), titlesEn = ai.titles.filter(title => title.lang === 'en');
  return <article className={styles.report}>
    <header className={`${styles.card} ${styles.reportHead}`}>
      <div><p className={styles.brand}>COOHOSTY</p><h2 style={{ marginTop: 8 }}>Audit de votre annonce</h2><p className={styles.meta}>{listing.title}<br/>{listing.platform} · {listing.type} · {listing.bedrooms} chambre{listing.bedrooms > 1 ? 's' : ''} · {listing.city}{listing.areaName ? `, ${listing.areaName}` : ''}</p></div>
      <p className={styles.meta} style={{ textAlign: 'end' }}>Commande {order}<br/>{new Date(audit.createdAt).toLocaleDateString('fr-FR')}<br/><a href={listing.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>Voir l’annonce</a></p>
    </header>

    <section className={`${styles.card} ${styles.section}`}>
      <div className={styles.scoreRow}>
        <div className={styles.score}><div><strong>{audit.score ?? '—'}</strong><span>/ 100</span></div></div>
        <div style={{ flex: 1, minWidth: 220 }}><p className={styles.verdict}>{audit.verdict || 'Note impossible : informations insuffisantes'}</p><p>{ai.summary}</p></div>
      </div>
      {ai.strengths.length > 0 && <><h3 style={{ marginTop: 18 }}>Points forts</h3><ul>{ai.strengths.map(item => <li key={item}>{item}</li>)}</ul></>}
    </section>

    <section className={`${styles.card} ${styles.section}`}>
      <h3>Corrections, de la plus importante à la moins importante</h3>
      {audit.fixes.length ? audit.fixes.map(fix => <div className={styles.fix} key={fix.id}><strong>{fix.label}</strong><em>+{Math.round(fix.gain)} pts</em><p>{fix.fix}</p></div>) : <p>Aucune correction importante : l’annonce est déjà bien préparée.</p>}
    </section>

    <section className={`${styles.card} ${styles.section}`}>
      <h3>Détail des 11 critères</h3>
      <div className="table-scroll"><table className={styles.table}><thead><tr><th>Critère</th><th>Niveau</th><th>Ce que nous avons vu</th></tr></thead><tbody>{audit.criteria.map(item => <tr key={item.id}><td>{item.label} <span className={styles.source}>({item.points} pts)</span></td><td><span className={`${styles.level} ${styles[item.level]}`}>{levelText[item.level]}</span></td><td>{item.observation || '—'}</td></tr>)}</tbody></table></div>
      <p className={styles.source} style={{ marginTop: 8 }}>« Non visible » : le critère n’apparaît pas dans les captures envoyées ; il n’est pas compté dans la note.</p>
    </section>

    <section className={`${styles.card} ${styles.section}`}>
      <h3>Nouveaux titres</h3>
      {[...titlesFr, ...titlesEn].map((title, index) => <div className={styles.copyBox} key={index}><small>{title.lang === 'fr' ? 'Français' : 'Anglais'} · {title.text.length} caractères</small>{title.text}</div>)}
      <h3 style={{ marginTop: 14 }}>Nouvelle description</h3>
      <div className={styles.copyBox}><small>Français</small>{ai.descriptionFr}</div>
      <div className={styles.copyBox}><small>Anglais</small>{ai.descriptionEn}</div>
      <p className={styles.source}>Remplacez chaque « [à confirmer] » par la bonne information avant de publier.</p>
    </section>

    <section className={`${styles.card} ${styles.section}`}>
      <h3>Plan photo</h3><ol>{ai.photoPlan.map(item => <li key={item}>{item}</li>)}</ol>
      {ai.amenitiesToAdd.length > 0 && <><h3 style={{ marginTop: 16 }}>Équipements à cocher ou à ajouter</h3><ul>{ai.amenitiesToAdd.map(item => <li key={item}>{item}</li>)}</ul></>}
    </section>

    <section className={`${styles.card} ${styles.section}`}>
      <h3>Prix</h3><p>{ai.pricingAdvice}</p>
      {market.pricing && <><div className={styles.numbers} style={{ marginTop: 12 }}><div><span>Prix de base</span><strong>{money(market.pricing.base)}</strong></div><div><span>Prix plancher</span><strong>{money(market.pricing.min)}</strong></div><div><span>Week-end</span><strong>{money(market.pricing.weekend)}</strong></div></div>
        {(() => { const steps = priceSteps(listing.nightlyPrice, market.pricing.base); return steps && listing.nightlyPrice !== null ? <p>Montée conseillée par paliers, toutes les 2 semaines si le calendrier continue de se remplir (sinon, restez au palier précédent) : <strong>{[listing.nightlyPrice, ...steps].map(money).join(' → ')}</strong>.</p> : null; })()}
        <p>{needsLaunchPrice(listing.reviews) ? <>Prix de lancement conseillé pour obtenir les premiers avis : <strong>{money(market.pricing.launch)}</strong> par nuit. </> : null}Prix maximum en forte demande : <strong>{money(market.pricing.max)}</strong>.</p>
        <div className="table-scroll"><table className={styles.table} style={{ marginTop: 10 }}><thead><tr><th>Mois</th><th>Prix conseillé par nuit</th><th>Saison</th></tr></thead><tbody>{market.pricing.months.map(month => <tr key={month.month}><td>{month.month}</td><td>{money(month.price)}</td><td>{month.low ? 'Basse' : 'Normale ou haute'}</td></tr>)}</tbody></table></div></>}
    </section>

    {market.scenarios && <section className={`${styles.card} ${styles.section}`}>
      <h3>Revenus possibles</h3>
      <div className={styles.numbers}><div><span>Prudent</span><strong>{money(market.scenarios.low)}</strong></div><div><span>Médiane du marché</span><strong>{money(market.scenarios.mid)}</strong></div><div><span>Annonce bien gérée</span><strong>{money(market.scenarios.high)}</strong></div></div>
      <p className={styles.source}>Par mois, réservations brutes avant frais de plateforme, ménage et charges. {market.scenarios.method}</p>
      {market.months && <div className="table-scroll"><table className={styles.table} style={{ marginTop: 10 }}><thead><tr><th>Mois</th><th>Revenu estimé</th><th>Occupation du marché</th></tr></thead><tbody>{market.months.map(month => <tr key={month.month}><td>{month.month}</td><td>{money(month.revenue)}</td><td>{month.occupancy.toLocaleString('fr-FR')} %</td></tr>)}</tbody></table></div>}
    </section>}

    <section className={`${styles.card} ${styles.section}`}>
      <h3>Pour remonter dans les résultats</h3><ul>{ai.visibilityActions.map(item => <li key={item}>{item}</li>)}</ul>
      <p className={styles.source} style={{ marginTop: 8 }}>Aucune plateforme ne permet de garantir une place sur la première page : ces actions augmentent vos chances.</p>
    </section>

    <section className={`${styles.card} ${styles.section}`}>
      <h3>Et maintenant ?</h3>
      <p>Vous pouvez appliquer ces corrections vous-même. Si vous préférez que COOHOSTY s’en occupe et gère votre logement, les 490 MAD de cet audit sont déduits de votre première commission.</p>
      <p className={styles.source}>Audit préparé à partir du texte et des captures envoyés, puis des données de marché AirROI et Airbtics utilisées par COOHOSTY.</p>
    </section>
  </article>;
}
