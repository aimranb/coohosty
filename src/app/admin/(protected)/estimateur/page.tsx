import { db } from '@/lib/db';
import { requireAdmin } from '@/server/auth';
import { revenueBenchmarkConfigured } from '@/server/revenue-benchmark';
import { prefillFromRequest } from '@/lib/estimate-prefill';
import { Estimator } from '@/components/admin/estimator';

export const metadata = { title: 'COOHOSTY — Estimateur' };

export default async function EstimatorPage({ searchParams }: { searchParams: Promise<{ demande?: string | string[] }> }) {
  await requireAdmin();
  const { demande } = await searchParams;
  const id = typeof demande === 'string' && /^[a-z0-9]{10,40}$/i.test(demande) ? demande : null;
  const request = id ? await db.auditRequest.findUnique({
    where: { id },
    select: { id: true, fullName: true, phone: true, comments: true, property: { select: { city: true, neighborhood: true, type: true, bedrooms: true } } },
  }) : null;
  const prefill = request ? prefillFromRequest(request) : undefined;
  // La clé force un formulaire neuf quand on passe d'une demande à une autre.
  return <Estimator key={prefill?.requestId ?? 'libre'} pricelabs={revenueBenchmarkConfigured()} request={prefill}/>;
}
