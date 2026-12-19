'use client';
import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cityBaselines, comparableScenarios, estimatorCities, occupancyScenarios, ownerKeeps, pricelabsScenarios, type Comparable, type EstimatorCity } from '@/lib/estimator';
import type { RequestPrefill } from '@/lib/estimate-prefill';
import { areaAdrFactor, areaIndex, areaSources, casablancaAreas, suggestArea } from '@/config/casablanca-areas';
import { defaultPricing, listingCriteria, monthlyProjection, pricingPlan, scoreListing, SEASONALITY_SOURCE, suggestedBasePrice, type Level, type ListingAnswers, type PricingSettings } from '@/lib/audit-tools';
import styles from './estimator.module.css';

type Benchmark = { lower: number; upper: number; currency: string; listings: number; retrievedAt: string };
type Plan = 'COHOST' | 'OPTIMIZE' | 'AUDIT';
type State = {
  owner: string; phone: string; date: string; city: EstimatorCity; address: string; type: string; bedrooms: number; standing: number; adjustment: number;
  situation: 'empty' | 'long' | 'str'; current: number; commission: number; airbnbFee: number; charges: number; eurRate: number;
  wins: number[]; comparables: Comparable[]; plan: Plan; note: string; area: string;
  listing: ListingAnswers; pricing: Partial<PricingSettings>;
};

const WINS = ['Photos professionnelles', 'Titre et description réécrits en français et en anglais', 'Prix ajustés chaque jour selon la demande', 'Serrure à code pour arrivée autonome', 'Wi-Fi rapide et espace de travail', 'Literie et linge de qualité hôtelière', 'Climatisation ou chauffage', 'Durée minimale de séjour adaptée', 'Guide d’accueil et règlement intérieur'];
const PLANS: Record<Plan, [string, string]> = {
  COHOST: ['COHOST : gestion complète', 'Annonce, prix, voyageurs, arrivées, ménage et rapport mensuel. Commission de {c} % du montant versé par Airbnb, rien si pas de réservation. Période d’essai de 3 mois.'],
  OPTIMIZE: ['OPTIMIZE : gestion des prix', 'Vous gardez la relation avec les voyageurs ; nous pilotons les prix et le calendrier, avec un rapport mensuel. Tarif sur devis.'],
  AUDIT: ['AUDIT : audit et plan d’action', 'Analyse complète de votre annonce et plan d’action détaillé pour 490 MAD, déduits de votre première commission si vous choisissez COHOST dans les 30 jours.'],
};
const STORAGE = 'coohosty-admin-estimator';
const SOURCE_IDS = ['airbtics', 'airroi'] as const;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const initial = (): State => ({ owner: '', phone: '', date: today(), city: 'Casablanca', address: '', type: 'Appartement', bedrooms: 2, standing: 0, adjustment: 0, situation: 'empty', current: 0, commission: 20, airbnbFee: 3, charges: 600, eurRate: 10.8, wins: [0, 1, 2], comparables: [], plan: 'COHOST', note: '', area: '', listing: {}, pricing: {} });
const mad = (value: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value))} MAD`;
const bedroomLabel = (n: number) => (n === 0 ? 'studio' : n >= 4 ? `${n} chambres` : n === 1 ? '1 chambre' : `${n} chambres`);

const fromRequest = (request: RequestPrefill): State => {
  const city = request.city ?? 'Casablanca';
  return { ...initial(), owner: request.owner, phone: request.phone, city, address: request.address, type: request.type, bedrooms: request.bedrooms, commission: cityBaselines[city].commission, area: city === 'Casablanca' ? suggestArea(request.address)?.id ?? '' : '' };
};

export function Estimator({ pricelabs, request }: { pricelabs: boolean; request?: RequestPrefill }) {
  const [s, setS] = useState<State>(() => (request ? fromRequest(request) : initial()));
  const [benchmark, setBenchmark] = useState<Benchmark | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  // Enregistré sur cet appareil à chaque modification, repris seulement à la demande.
  const update = (next: (previous: State) => State) => setS(previous => { const value = next(previous); try { localStorage.setItem(STORAGE, JSON.stringify(value)); } catch { /* stockage indisponible */ } return value; });
  function restore() {
    try { const raw = localStorage.getItem(STORAGE); if (!raw) { setStatus('Aucun audit enregistré sur cet appareil.'); return; } setS({ ...initial(), ...JSON.parse(raw) as Partial<State> }); setBenchmark(null); setStatus('Dernier audit repris.'); } catch { setStatus('Aucun audit enregistré sur cet appareil.'); }
  }

  const set = <K extends keyof State>(key: K, value: State[K]) => update(previous => ({ ...previous, [key]: value }));
  const rate = benchmark && benchmark.currency !== 'MAD' ? s.eurRate : 1;
  const area = s.city === 'Casablanca' ? casablancaAreas.find(item => item.id === s.area) ?? null : null;
  const areaAdjustment = useMemo(() => (area ? { name: area.name, index: areaIndex(area), source: areaSources[area.source].name, period: area.period ?? areaSources[area.source].period } : null), [area]);
  const isCasablanca = s.city === 'Casablanca';
  const validComparables = s.comparables.filter(item => item.nightly > 0 && item.occupancy > 0 && item.occupancy <= 100);
  const comparablesNightly = validComparables.length >= 3 ? validComparables.reduce((sum, item) => sum + item.nightly, 0) / validComparables.length : null;
  const suggestedBase = isCasablanca || comparablesNightly
    ? suggestedBasePrice(s.bedrooms, s.adjustment, comparablesNightly, area ? areaAdrFactor(area) : 1)
    : (cityBaselines[s.city].adr ?? 0) * (1 + s.adjustment / 100);
  // Sans PriceLabs ni comparables : prix de base × taux d'occupation (même calcul que l'audit d'annonce).
  const marketArea = useMemo(() => (area && areaAdjustment ? { name: area.name, occupancy: area.occupancy, source: areaAdjustment.source, period: areaAdjustment.period } : null), [area, areaAdjustment]);
  const scenarios = useMemo(() => (benchmark ? pricelabsScenarios(benchmark, rate) : comparableScenarios(s.comparables, s.adjustment) ?? occupancyScenarios({ city: s.city, nightly: suggestedBase, area: marketArea })), [benchmark, rate, s.comparables, s.adjustment, s.city, suggestedBase, marketArea]);
  const keep = ownerKeeps(scenarios.mid, s.airbnbFee, s.commission, s.charges);
  const pricingSettings: PricingSettings = { ...defaultPricing(suggestedBase), ...s.pricing };
  const prices = pricingPlan(pricingSettings);
  const months = monthlyProjection(scenarios.mid);
  const listingScore = scoreListing(s.listing);
  const showScore = s.situation === 'str' && listingScore.score !== null;
  const setPricing = (key: keyof PricingSettings, value: string) => update(p => { const next = { ...p.pricing }; if (value === '') delete next[key]; else next[key] = Number(value); return { ...p, pricing: next }; });
  const title = `${s.type}, ${bedroomLabel(s.bedrooms)}${s.address ? ` à ${s.address}` : ''}, ${s.city}`;
  const years = [{ label: 'Prudent', value: scenarios.low * 12 }, { label: 'Moyen', value: scenarios.mid * 12, tone: 'dark' }, { label: benchmark ? 'Haut' : 'Optimisé', value: scenarios.high * 12, tone: 'accent' }, ...(s.situation === 'long' && s.current ? [{ label: 'Location à l’année', value: s.current * 12 }] : [])];
  const maxYear = Math.max(...years.map(year => year.value), 1);
  const baseline = cityBaselines[s.city];

  async function askPriceLabs() {
    if (!s.address.trim()) { setStatus('Indiquez d’abord l’adresse ou le quartier du bien.'); return; }
    setBusy(true); setStatus('Recherche PriceLabs…');
    try {
      const response = await fetch('/api/admin/estimator', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ city: request && !request.city ? request.cityLabel : s.city, address: s.address, bedrooms: s.bedrooms }) });
      if (response.status === 401) { setStatus('Votre session a expiré : reconnectez-vous à l’espace admin.'); setBusy(false); return; }
      if (!response.ok) throw new Error();
      const data = await response.json() as { configured: boolean; benchmark: Benchmark | null };
      if (!data.configured) setStatus('La clé PriceLabs n’est pas encore ajoutée sur le site. Calcul basé sur la moyenne du marché.');
      else if (!data.benchmark) setStatus('PriceLabs n’a pas assez d’annonces comparables pour cette adresse (minimum 10). Ajoutez des annonces comparables ci-dessous.');
      else { setBenchmark(data.benchmark); setStatus(`PriceLabs : ${data.benchmark.listings} annonces comparables trouvées.`); }
    } catch { setStatus('La recherche PriceLabs a échoué. Réessayez dans un instant.'); }
    setBusy(false);
  }

  async function saveToRequest() {
    if (!request) return;
    setBusy(true); setStatus('Enregistrement dans la demande…');
    try {
      const response = await fetch(`/api/admin/requests/${request.requestId}/estimate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ low: Math.round(scenarios.low), mid: Math.round(scenarios.mid), high: Math.round(scenarios.high), keeps: Math.round(keep.keeps), commission: s.commission, source: scenarios.source, plan: s.plan }) });
      if (response.status === 401) setStatus('Votre session a expiré : reconnectez-vous à l’espace admin.');
      else if (!response.ok) throw new Error();
      else setStatus(`Estimation enregistrée dans la demande de ${request.owner}.`);
    } catch { setStatus('L’enregistrement a échoué. Réessayez dans un instant.'); }
    setBusy(false);
  }

  // Le navigateur propose le titre de la page comme nom du fichier PDF.
  function downloadPdf() {
    const previous = document.title;
    const name = (s.owner.trim() || title).replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    document.title = `Estimation COOHOSTY - ${name}${s.date ? ` - ${s.date}` : ''}`;
    const restore = () => { document.title = previous; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore);
    setStatus('Dans la fenêtre qui s’ouvre, choisissez « Enregistrer au format PDF » comme destination, puis « Enregistrer ».');
    window.print();
  }

  async function copySummary() {
    const text = `Bonjour ${s.owner}, voici l’estimation COOHOSTY pour votre ${title.toLowerCase()} :\n• Revenus estimés : ${mad(scenarios.low)} à ${mad(scenarios.high)} par mois (moyen ${mad(scenarios.mid)})\n• Ce que vous gardez (moyen) : environ ${mad(keep.keeps)} par mois après frais Airbnb, commission de ${s.commission} % et charges\n• Commission uniquement sur les réservations, période d’essai de 3 mois\nJe vous envoie l’audit complet en PDF. On en parle quand vous voulez ?`;
    try { await navigator.clipboard.writeText(text); setStatus('Résumé copié : collez-le dans WhatsApp.'); } catch { setStatus('Copie impossible dans ce navigateur.'); }
  }

  const cmp = s.situation === 'long' && s.current
    ? `Aujourd’hui loué à l’année ${mad(s.current)} par mois : ${keep.keeps > s.current ? `la location courte durée rapporterait environ ${mad(keep.keeps - s.current)} de plus par mois dans le scénario moyen.` : 'la location à l’année reste comparable ou supérieure dans le scénario moyen ; la décision dépend du scénario visé.'}`
    : s.situation === 'str' && s.current ? `Revenu Airbnb actuel : ${mad(s.current)} par mois. Objectif avec COOHOSTY : ${mad(scenarios.high)} par mois de réservations.`
    : 'Aujourd’hui le bien est vide : chaque réservation est un revenu en plus.';
  const sourceLabel = scenarios.source === 'pricelabs' ? `Données PriceLabs${benchmark?.currency !== 'MAD' ? ` (euros convertis à ${s.eurRate} MAD)` : ''}` : scenarios.source === 'comparables' ? 'Annonces comparables relevées' : 'Moyenne du marché AirROI';

  return <div className={styles.page}>
    <div className={`admin-heading ${styles.noPrint}`}><div><h1>Estimateur de revenus</h1><p>Remplissez la fiche pendant le rendez-vous. L’audit se met à jour à droite.</p></div>
      <div className={styles.actions}>{request && <button type="button" className="button" disabled={busy} onClick={saveToRequest}>Enregistrer dans la demande</button>}<button type="button" className={request ? 'button button-outline' : 'button'} onClick={downloadPdf}>Télécharger le PDF</button><button type="button" className="button button-outline" onClick={copySummary}>Copier le résumé WhatsApp</button><button type="button" className="button button-outline" onClick={() => { setS(request ? fromRequest(request) : initial()); setBenchmark(null); setStatus(''); }}>{request ? 'Repartir de la demande' : 'Nouvel audit'}</button><button type="button" className="button button-outline" onClick={restore}>Reprendre le dernier audit</button></div></div>
    {request && <div className={`${styles.request} ${styles.noPrint}`}><p>Demande de <strong>{request.owner}</strong>{request.cityLabel ? ` · ${request.cityLabel}` : ''} : la fiche est préremplie avec ses réponses.</p><Link href={`/admin/requests/${request.requestId}`}>← Retour à la demande</Link>{!request.city && <p className={styles.warning}>{request.cityLabel || 'Cette ville'} n’a pas de moyenne de marché dans l’estimateur. Ajoutez au moins 3 annonces comparables (ou utilisez PriceLabs) pour une estimation fiable.</p>}</div>}
    {status && <p className={`${styles.status} ${styles.noPrint}`} role="status">{status}</p>}
    <div className={styles.layout}>
      <form className={`${styles.form} ${styles.noPrint}`} onSubmit={event => event.preventDefault()}>
        <fieldset><legend>Le propriétaire</legend>
          <label>Nom<input id="est-owner" value={s.owner} onChange={e => set('owner', e.target.value)}/></label>
          <div className={styles.two}><label>Téléphone<input id="est-phone" inputMode="tel" value={s.phone} onChange={e => set('phone', e.target.value)}/></label><label>Date<input id="est-date" type="date" value={s.date} onChange={e => set('date', e.target.value)}/></label></div>
        </fieldset>
        <fieldset><legend>Le bien</legend>
          <div className={styles.two}><label>Ville<select id="est-city" value={s.city} onChange={e => { const city = e.target.value as EstimatorCity; update(p => ({ ...p, city, commission: cityBaselines[city].commission, area: city === 'Casablanca' ? p.area : '' })); setBenchmark(null); }}>{estimatorCities.map(city => <option key={city}>{city}</option>)}</select></label>
            <label>Adresse ou quartier<input id="est-address" value={s.address} onChange={e => { const address = e.target.value; update(p => ({ ...p, address, area: p.area || (p.city === 'Casablanca' ? suggestArea(address)?.id ?? '' : '') })); setBenchmark(null); }}/></label></div>
          <div className={styles.two}><label>Type<select id="est-type" value={s.type} onChange={e => set('type', e.target.value)}>{['Appartement', 'Studio', 'Villa', 'Riad ou maison'].map(type => <option key={type}>{type}</option>)}</select></label>
            <label>Chambres<select id="est-bedrooms" value={s.bedrooms} onChange={e => { set('bedrooms', Number(e.target.value)); setBenchmark(null); }}>{[0, 1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n === 0 ? 'Studio' : n}</option>)}</select></label></div>
          {s.city === 'Casablanca' && <><label>Secteur de Casablanca<select id="est-area" value={s.area} onChange={e => set('area', e.target.value)}><option value="">Tout Casablanca (sans secteur)</option>{SOURCE_IDS.map(source => <optgroup key={source} label={`${areaSources[source].name} (${areaSources[source].period})`}>{casablancaAreas.filter(item => item.source === source).map(item => <option key={item.id} value={item.id}>{item.name} · indice {areaIndex(item).toFixed(2).replace('.', ',')}</option>)}</optgroup>)}</select></label>
            {area?.note && <p className={styles.hint}>{area.note}</p>}
            {SOURCE_IDS.map(source => { const info = areaSources[source]; const money = (value: number) => info.currency === 'USD' ? `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value)} $` : mad(value); return <details key={source} className={styles.ranking}><summary>Classement {info.name} ({info.period})</summary>
              <table><thead><tr><th>{source === 'airroi' ? 'Secteur' : 'Quartier'}</th><th>{info.revenueLabel}</th><th>Nuit</th><th>Occup.</th><th>Annonces</th></tr></thead><tbody>{casablancaAreas.filter(item => item.source === source).map(item => <tr key={item.id} className={item.id === s.area ? styles.current : undefined}><td>{item.name}</td><td>{money(item.annualRevenue)}</td><td>{money(item.adr)}</td><td>{item.occupancy} %</td><td>{item.listings}{item.period ? '*' : ''}</td></tr>)}</tbody></table>
              <p className={styles.hint}>{source === 'airroi' ? 'Revenus bruts moyens par annonce active, toutes tailles confondues, avant ménage, frais de plateforme, gestion et taxes. * Aïn Sebaâ : mai 2025 – avr. 2026.' : `Chiffres en dollars, tels qu’affichés par Airbtics. Casablanca entière : ${money(info.cityAnnualRevenue)} par an. Seuls ces 5 quartiers sont visibles avec le compte gratuit.`} <a href={info.url} target="_blank" rel="noopener noreferrer">Source {info.name}</a></p>
            </details>; })}</>}
          <button type="button" className="button" disabled={busy} onClick={askPriceLabs}>{busy ? 'Recherche…' : pricelabs ? 'Chercher les chiffres PriceLabs' : 'Chercher PriceLabs (clé à ajouter)'}</button>
          {benchmark && benchmark.currency !== 'MAD' && <label>Taux euro → dirham (à vérifier)<input id="est-rate" type="number" step="0.01" min="1" value={s.eurRate} onChange={e => set('eurRate', Number(e.target.value) || 1)}/></label>}
          <label>Standing<select id="est-standing" value={s.standing} onChange={e => update(p => ({ ...p, standing: Number(e.target.value), adjustment: Number(e.target.value) }))}><option value={-15}>Basique</option><option value={0}>Bon</option><option value={15}>Haut de gamme</option></select></label>
          <label>Ajustement manuel : {s.adjustment > 0 ? '+' : ''}{s.adjustment} %<input id="est-adjust" type="range" min={-40} max={60} step={5} value={s.adjustment} onChange={e => set('adjustment', Number(e.target.value))}/></label>
          <p className={styles.hint}>L’ajustement s’applique à la moyenne du marché et aux comparables, pas aux chiffres PriceLabs. Le secteur ne sert que pour la moyenne du marché.</p>
          <div className={styles.two}><label>Situation actuelle<select id="est-situation" value={s.situation} onChange={e => set('situation', e.target.value as State['situation'])}><option value="empty">Vide</option><option value="long">Loué à l’année</option><option value="str">Déjà sur Airbnb</option></select></label>
            {s.situation !== 'empty' && <label>{s.situation === 'long' ? 'Loyer actuel / mois (MAD)' : 'Revenu Airbnb / mois (MAD)'}<input id="est-current" type="number" min={0} step={100} value={s.current || ''} onChange={e => set('current', Number(e.target.value))}/></label>}</div>
        </fieldset>
        <fieldset><legend>Annonces comparables</legend>
          <p className={styles.hint}>Facultatif. Avec 3 annonces ou plus (même quartier, même nombre de chambres), le calcul se base sur elles quand PriceLabs n’est pas utilisé.</p>
          {s.comparables.map((item, index) => <div className={styles.comp} key={index}>
            <label>Annonce<input value={item.name} onChange={e => set('comparables', s.comparables.map((c, i) => i === index ? { ...c, name: e.target.value } : c))}/></label>
            <label>Prix / nuit<input type="number" min={0} value={item.nightly || ''} onChange={e => set('comparables', s.comparables.map((c, i) => i === index ? { ...c, nightly: Number(e.target.value) } : c))}/></label>
            <label>Occupation %<input type="number" min={0} max={100} value={item.occupancy || ''} onChange={e => set('comparables', s.comparables.map((c, i) => i === index ? { ...c, occupancy: Number(e.target.value) } : c))}/></label>
            <button type="button" aria-label="Supprimer l’annonce" onClick={() => set('comparables', s.comparables.filter((_, i) => i !== index))}>✕</button></div>)}
          <button type="button" className="button button-outline" onClick={() => set('comparables', [...s.comparables, { name: '', nightly: 0, occupancy: 0 }])}>Ajouter une annonce</button>
        </fieldset>
        <fieldset><legend>Frais et commission</legend>
          <div className={styles.two}><label>Commission (%)<input id="est-commission" type="number" min={0} max={50} value={s.commission} onChange={e => set('commission', Number(e.target.value))}/></label><label>Frais Airbnb hôte (%)<input id="est-fee" type="number" min={0} max={20} step={0.5} value={s.airbnbFee} onChange={e => set('airbnbFee', Number(e.target.value))}/></label></div>
          <label>Charges du propriétaire / mois (MAD)<input id="est-charges" type="number" min={0} step={50} value={s.charges} onChange={e => set('charges', Number(e.target.value))}/></label>
        </fieldset>
        <fieldset><legend>Améliorations rapides</legend>
          {WINS.map((win, index) => <label key={win} className={styles.check}><input type="checkbox" checked={s.wins.includes(index)} onChange={e => set('wins', e.target.checked ? [...s.wins, index] : s.wins.filter(i => i !== index))}/>{win}</label>)}
        </fieldset>
        {s.situation === 'str' && <fieldset><legend>Note de l’annonce actuelle</legend>
          <p className={styles.hint}>Regardez l’annonce du propriétaire et notez chaque point. La note sur 100 et la liste des corrections apparaissent dans l’audit.</p>
          {listingCriteria.map(item => <label key={item.id}>{item.label} ({item.points} pts)<select value={s.listing[item.id] ?? ''} onChange={e => update(p => { const listing = { ...p.listing }; if (e.target.value) listing[item.id] = e.target.value as Level; else delete listing[item.id]; return { ...p, listing }; })}><option value="">— Non évalué</option><option value="ok">Bien : {item.levels.ok}</option><option value="mid">Moyen : {item.levels.mid}</option><option value="ko">À corriger : {item.levels.ko}</option></select></label>)}
          {listingScore.score !== null && <p className={styles.hint}>Note actuelle : <strong>{listingScore.score}/100</strong> ({listingScore.rated} critères sur {listingScore.total} évalués).</p>}
        </fieldset>}
        <fieldset><legend>Stratégie de prix</legend>
          <p className={styles.hint}>Prix de base proposé : {mad(suggestedBase)} par nuit ({comparablesNightly ? 'moyenne des annonces comparables' : isCasablanca ? `prix moyen des logements de même taille à Casablanca${area ? `, corrigé par le secteur ${area.name}` : ''}` : `prix moyen à ${s.city}`}, ajusté du standing). Laissez vide pour garder la proposition.</p>
          <div className={styles.two}><label>Prix de base / nuit (MAD)<input type="number" min={0} step={10} placeholder={String(Math.round(suggestedBase / 10) * 10)} value={s.pricing.base ?? ''} onChange={e => setPricing('base', e.target.value)}/></label><label>Séjour minimum (nuits)<input type="number" min={1} max={30} placeholder="2" value={s.pricing.minStay ?? ''} onChange={e => setPricing('minStay', e.target.value)}/></label></div>
          <div className={styles.two}><label>Prix minimum : −% du prix de base<input type="number" min={0} max={80} placeholder="25" value={s.pricing.minPercent ?? ''} onChange={e => setPricing('minPercent', e.target.value)}/></label><label>Prix maximum : +% du prix de base<input type="number" min={0} max={300} placeholder="50" value={s.pricing.maxPercent ?? ''} onChange={e => setPricing('maxPercent', e.target.value)}/></label></div>
          <div className={styles.two}><label>Week-end (ven. et sam.) : +%<input type="number" min={0} max={100} placeholder="10" value={s.pricing.weekendPercent ?? ''} onChange={e => setPricing('weekendPercent', e.target.value)}/></label><label>Remise de lancement : −%<input type="number" min={0} max={60} placeholder="20" value={s.pricing.launchPercent ?? ''} onChange={e => setPricing('launchPercent', e.target.value)}/></label></div>
        </fieldset>
        <fieldset><legend>Recommandation</legend>
          <label>Offre conseillée<select id="est-plan" value={s.plan} onChange={e => set('plan', e.target.value as Plan)}><option value="COHOST">COHOST</option><option value="OPTIMIZE">OPTIMIZE</option><option value="AUDIT">AUDIT (490 MAD)</option></select></label>
          <label>Notes pour le propriétaire<textarea id="est-note" value={s.note} onChange={e => set('note', e.target.value)}/></label>
        </fieldset>
        <fieldset className={styles.download}><legend>Télécharger l’estimation</legend>
          <p className={styles.hint}>Le PDF reprend l’audit affiché à droite : revenus estimés, ce que garde le propriétaire, la source des chiffres et la recommandation. Il est nommé avec le nom du propriétaire et la date.</p>
          <button type="button" className="button" onClick={downloadPdf}>Télécharger le PDF</button>
          <p className={styles.hint}>Sur ordinateur, choisissez « Enregistrer au format PDF » comme destination. Sur téléphone, appuyez sur « Imprimer », puis sur le bouton de partage pour enregistrer ou envoyer le PDF sur WhatsApp.</p>
        </fieldset>
      </form>

      <article className={styles.paper} id="audit">
        <div className={styles.top}><Image src="/logo/full.svg" alt="COOHOSTY" width={216} height={52} unoptimized/><div>Audit et estimation de revenus<br/>{s.date && new Date(`${s.date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}<br/>+212 663 448 785 · coohosty.com</div></div>
        <h2>{title}</h2>
        {s.owner && <p className={styles.sub}>Préparé pour {s.owner}</p>}
        <div className={styles.big}>
          <div><small>Scénario prudent</small><b>{mad(scenarios.low)}</b><span>par mois</span></div>
          <div className={styles.mid}><small>Scénario moyen</small><b>{mad(scenarios.mid)}</b><span>par mois</span></div>
          <div><small>{scenarios.source === 'pricelabs' ? 'Scénario haut' : 'Avec gestion optimisée'}</small><b>{mad(scenarios.high)}</b><span>par mois</span></div>
        </div>
        <p className={styles.method}><strong>{sourceLabel}.</strong> {scenarios.method}{scenarios.source === 'market' && baseline.topQuartile ? ` Les 25 % meilleures annonces de ${s.city} dépassent ${mad(baseline.topQuartile)} par mois.` : ''}</p>
        <h3>Ce que vous gardez chaque mois (scénario moyen)</h3>
        <table className={styles.table}><tbody>
          <tr><td>Revenus des réservations</td><td>{mad(scenarios.mid)}</td></tr>
          <tr><td>Frais Airbnb ({s.airbnbFee} %)</td><td>− {mad(keep.fee)}</td></tr>
          <tr><td>Montant versé par Airbnb</td><td>{mad(keep.payout)}</td></tr>
          <tr><td>Commission COOHOSTY ({s.commission} %)</td><td>− {mad(keep.commission)}</td></tr>
          <tr><td>Charges (eau, électricité, internet…)</td><td>− {mad(keep.charges)}</td></tr>
          <tr className={styles.total}><td>Vous gardez</td><td>{mad(keep.keeps)}</td></tr>
        </tbody></table>
        <p className={styles.cmp}>{cmp}</p>
        <h3>Sur une année</h3><p className={styles.method}>Revenus des réservations avant frais et commission{s.situation === 'long' && s.current ? ', comparés au loyer annuel actuel' : ''}.</p>
        <div className={styles.rows}>{years.map(year => <div className={styles.row} key={year.label}><span>{year.label}</span><i className={year.tone === 'dark' ? styles.dark : year.tone === 'accent' ? styles.accent : ''} style={{ width: `${(year.value / maxYear * 100).toFixed(1)}%` }}/><b>{mad(year.value)}</b></div>)}</div>
        {isCasablanca && <><h3>Mois par mois</h3><p className={styles.method}>Revenus estimés des réservations (scénario moyen) répartis selon la saisonnalité de Casablanca, et prix conseillé par nuit. Hautes saisons : juillet à septembre, décembre et janvier. Source : {SEASONALITY_SOURCE}.</p>
          <table className={`${styles.table} ${styles.months}`}><thead><tr><th>Mois</th><th>Revenus estimés</th><th>Prix conseillé / nuit</th></tr></thead><tbody>{months.map((month, index) => <tr key={month.month} className={month.low ? styles.low : undefined}><td>{month.month}</td><td>{mad(month.revenue)}</td><td>{mad(prices.months[index].price)}</td></tr>)}</tbody></table></>}
        {showScore && <><h3>Note de l’annonce actuelle</h3>
          <div className={styles.score}><b>{listingScore.score}<small>/100</small></b><span>{listingScore.verdict}{listingScore.rated < listingScore.total ? ` (${listingScore.rated} critères sur ${listingScore.total} évalués)` : ''}</span></div>
          {listingScore.fixes.length > 0 && <><p className={styles.method}>Corrections à faire, de la plus importante à la moins importante :</p><ol className={styles.fixes}>{listingScore.fixes.map(item => <li key={item.id}><strong>{item.label}</strong> (+{Math.round(item.gain)} pts) : {item.fix}</li>)}</ol></>}</>}
        <h3>Stratégie de prix recommandée</h3>
        <table className={styles.table}><tbody>
          <tr><td>Prix de base</td><td>{mad(prices.base)} / nuit</td></tr>
          <tr><td>Week-end (vendredi et samedi)</td><td>{mad(prices.weekend)} / nuit</td></tr>
          <tr><td>Prix minimum (dernière minute, basse saison)</td><td>{mad(prices.min)} / nuit</td></tr>
          <tr><td>Prix maximum (événements, haute saison)</td><td>{mad(prices.max)} / nuit</td></tr>
          <tr><td>Séjour minimum</td><td>{pricingSettings.minStay} nuit{pricingSettings.minStay > 1 ? 's' : ''} (1 nuit pour combler un trou de calendrier)</td></tr>
          <tr><td>Lancement : 3 premières réservations</td><td>{mad(prices.launch)} / nuit (−{pricingSettings.launchPercent} %)</td></tr>
        </tbody></table>
        <p className={styles.method}>Règles de départ : les prix sont ensuite ajustés chaque jour selon la demande avec PriceLabs. La remise de lancement sert à obtenir les premiers avis rapidement.</p>
        {s.wins.length > 0 && <><h3>Ce que nous améliorons en priorité</h3><ul>{s.wins.map(i => <li key={i}>{WINS[i]}</li>)}</ul></>}
        <h3>Notre recommandation</h3>
        <div className={styles.reco}><b>{PLANS[s.plan][0]}</b><p>{PLANS[s.plan][1].replace('{c}', String(s.commission))}</p>{s.note && <p>{s.note}</p>}</div>
        <h3>Prochaines étapes</h3>
        <ul><li>Validation de l’offre et signature du contrat de co-hosting.</li><li>Remise des clés et inventaire avec photos.</li><li>Annonce en ligne sous 10 jours, sur votre compte Airbnb avec COOHOSTY en co-hôte.</li><li>Rapport mensuel : réservations, revenus, avis.</li></ul>
        <p className={styles.fine}>Estimation indicative. {scenarios.source === 'pricelabs' ? `Source PriceLabs, consultée le ${benchmark ? new Date(benchmark.retrievedAt).toLocaleDateString('fr-FR') : ''} : fourchette des revenus annuels entre le 25e et le 75e percentile des annonces comparables, divisée par 12.` : `Sources : statistiques AirROI des annonces Airbnb actives (Casablanca : nov. 2025 – oct. 2026${area ? ` ; secteur ${area.name} : ${areaSources[area.source].name}, ${area.period ?? areaSources[area.source].period}` : ''}) et annonces comparables relevées. Le scénario optimisé ajoute 20 %, l’écart moyen constaté à Casablanca entre logements gérés par une conciergerie et logements gérés par leur propriétaire.`} Revenus non garantis : saison, disponibilités, équipements et réglementation (autorisation prévue par la loi 80-14) peuvent les faire varier.</p>
      </article>
    </div>
  </div>;
}
