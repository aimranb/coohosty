'use client';
import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';

type Range = { low: number; median: number; high: number };
type Answer = { ok: boolean; reason?: string; estimate?: { count: number; night: Range; occupancy: Range; month: Range & { average: number } }; tool?: { night: Range | null; occupancy: number | null; month: { low: number; median: number } | null } };
const reasons: Record<string, string> = {
  'no-key': 'La clé AIRROI_API_KEY manque dans Vercel.', refused: 'AirROI refuse la clé. Vérifiez la clé et votre crédit.', few: 'Moins de 10 logements comparables dans ce secteur : chiffres non utilisés.',
  unreadable: 'AirROI a répondu, mais pas dans le format attendu. Aucun chiffre n’est utilisé.', offline: 'AirROI ne répond pas. Réessayez plus tard.', limit: '30 essais déjà faits aujourd’hui. Réessayez demain.',
};
const mad = (value: number) => `${value.toLocaleString('fr-FR')} MAD`;

/** Essai de la connexion AirROI, à côté des chiffres de l'outil. */
export function AirroiTest({ areas, ready }: { areas: { id: string; name: string }[]; ready: boolean }) {
  const [areaId, setArea] = useState(areas[0].id), [bedrooms, setBedrooms] = useState(1), [busy, setBusy] = useState(false), [answer, setAnswer] = useState<Answer | null>(null);
  async function test() {
    if (busy) return;
    setBusy(true); setAnswer(null);
    try {
      const response = await fetch('/api/admin/airroi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ areaId, bedrooms }) });
      if (!response.ok) throw new Error();
      setAnswer(await response.json() as Answer);
    } catch { setAnswer({ ok: false, reason: 'offline' }); } finally { setBusy(false); }
  }
  const { estimate, tool } = answer ?? {};
  return <section className="admin-panel"><h2>Connexion AirROI</h2>
    <p style={{ fontSize: 14, marginBottom: 12 }}>{ready ? 'Comparez les chiffres AirROI avec ceux de l’outil. Un essai coûte 0,10 à 0,20 $. Les audits ne changent pas.' : 'Pas encore reliée. Dans Vercel, ouvrez Settings, puis Environment Variables, ajoutez AIRROI_API_KEY avec votre clé, puis relancez le déploiement.'}</p>
    {ready && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end' }}>
      <label style={{ fontSize: 14 }}>Quartier<br/><select value={areaId} onChange={event => setArea(event.target.value)} style={{ minHeight: 44, maxWidth: 260 }}>{areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}</select></label>
      <label style={{ fontSize: 14 }}>Chambres<br/><select value={bedrooms} onChange={event => setBedrooms(Number(event.target.value))} style={{ minHeight: 44 }}>{['Studio', '1', '2', '3', '4'].map((label, value) => <option key={label} value={value}>{label}</option>)}</select></label>
      <button type="button" className="button" onClick={test} disabled={busy}>{busy && <LoaderCircle className="spinner" size={17}/>}Tester</button>
    </div>}
    <div role="status">{answer && !answer.ok && <p style={{ fontSize: 14, marginTop: 14 }}>{reasons[answer.reason ?? ''] ?? reasons.offline}</p>}
      {estimate && tool && <><p style={{ fontSize: 14, marginTop: 14 }}><strong>Connexion réussie.</strong> {estimate.count} logements comparables.</p>
        <dl style={{ fontSize: 14, display: 'grid', gap: 14, marginTop: 14 }}>{[
          { label: 'Prix par nuit', airroi: `${mad(estimate.night.median)} (${estimate.night.low} à ${estimate.night.high})`, own: tool.night && `${mad(tool.night.median)} (${tool.night.low} à ${tool.night.high})` },
          { label: 'Occupation', airroi: `${estimate.occupancy.median} % (${estimate.occupancy.low} à ${estimate.occupancy.high})`, own: tool.occupancy !== null && `${tool.occupancy} %` },
          { label: 'Revenu par mois', airroi: `${mad(estimate.month.median)} (${mad(estimate.month.low)} à ${mad(estimate.month.high)})`, own: tool.month && `${mad(tool.month.low)} (prudent) à ${mad(tool.month.median)} (référence)` },
        ].map(row => <div key={row.label}><dt><strong>{row.label}</strong></dt><dd style={{ margin: 0 }}>AirROI : {row.airroi}</dd><dd style={{ margin: 0 }}>Outil : {row.own || '—'}</dd></div>)}</dl></>}</div>
  </section>;
}
