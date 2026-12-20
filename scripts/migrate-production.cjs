// Applique les migrations Prisma pendant le déploiement de production sur Vercel uniquement.
// Les migrations sont additives. En cas d'échec, le déploiement continue : le code sait fonctionner sans la nouvelle table.
const { execSync } = require('node:child_process');
if (process.env.VERCEL_ENV !== 'production' || !process.env.DIRECT_URL) {
  console.log('Migrations skipped (not a Vercel production build).');
  process.exit(0);
}
try {
  execSync('npx prisma migrate deploy', { stdio: 'inherit' });
} catch {
  console.warn('Prisma migrate deploy failed. Run "npm run db:migrate" against production before relying on new tables.');
}
