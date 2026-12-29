import 'server-only';
import { Resend } from 'resend';
import { site } from '@/config/site';
import { sendPush } from './push';
import { rateLimit } from './rate-limit';

/** Cause lisible par le propriétaire du site, à partir de l'erreur de l'analyse. */
export function aiFailure(message: string) {
  if (message.includes('credit')) return 'Crédit Claude épuisé. Rechargez-le sur platform.claude.com, page Billing.';
  if (message === 'missing key' || /^api 40[13]/.test(message)) return 'Clé Claude absente ou refusée. Vérifiez ANTHROPIC_API_KEY dans Vercel.';
  if (/^api (429|5\d\d)/.test(message)) return 'Service Claude surchargé. Si cela continue, regardez status.claude.com.';
  return `Erreur : ${message.slice(0, 80)}.`;
}

/**
 * L'analyse par l'IA ne marche pas : le visiteur reçoit seulement une note provisoire. L'équipe est prévenue au plus une fois par heure,
 * sur ses téléphones, ou par e-mail si aucun téléphone n'est enregistré. Une panne ici ne bloque jamais le visiteur.
 */
export async function alertAiFailure(message: string) {
  try {
    if (!await rateLimit('ai-failure-alert', 1, 3600)) return;
    const body = `${aiFailure(message)} Les visiteurs reçoivent une note provisoire. Pensez à arrêter les publicités.`;
    if (await sendPush({ title: 'L’analyse des annonces est en panne', body, url: '/admin/commandes', tag: 'ai-failure' })) return;
    const apiKey = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM;
    if (!apiKey || !from) { console.error('AI failure alert not delivered: no phone registered, email not configured'); return; }
    const result = await new Resend(apiKey).emails.send({ from, to: process.env.INTERNAL_NOTIFICATION_EMAIL || site.email, subject: 'COOHOSTY : l’analyse des annonces est en panne', text: `${body}\n\n${site.url}/admin/commandes` });
    if (result.error) console.error('AI failure alert not delivered', result.error.name);
  } catch (error) { console.error('AI failure alert unavailable', error instanceof Error ? error.name : 'Error'); }
}
