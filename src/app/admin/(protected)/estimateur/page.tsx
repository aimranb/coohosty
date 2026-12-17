import { requireAdmin } from '@/server/auth';
import { revenueBenchmarkConfigured } from '@/server/revenue-benchmark';
import { Estimator } from '@/components/admin/estimator';

export const metadata = { title: 'COOHOSTY — Estimateur' };

export default async function EstimatorPage() {
  await requireAdmin();
  return <Estimator pricelabs={revenueBenchmarkConfigured()}/>;
}
