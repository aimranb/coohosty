import 'server-only';
import { db } from '@/lib/db';
import { privateDigest } from './security';
export async function rateLimit(identifier: string, max: number, windowSeconds: number) {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = privateDigest(`${identifier}:${bucket}`);
  const record = await db.rateLimit.upsert({ where: { key }, create: { key, expiresAt: new Date((bucket + 1) * windowSeconds * 1000) }, update: { count: { increment: 1 } } });
  return record.count <= max;
}
/**
 * Limites par connexion et par heure. Sur un réseau mobile marocain, beaucoup de visiteurs d'une publicité partagent la même adresse.
 * Une analyse lit l'annonce deux fois (au collage du lien, puis à l'analyse), et un visiteur peut coller plusieurs liens.
 */
export const AUDITS_PER_HOUR = 40, READS_PER_HOUR = 160;
/** Nombre de notes gratuites par jour sur tout le site, pour plafonner les crédits IA (LISTING_AUDIT_DAILY_LIMIT dans Vercel). */
export function dailyAuditLimit() {
  const value = Number(process.env.LISTING_AUDIT_DAILY_LIMIT);
  return Number.isInteger(value) && value > 0 ? value : 60;
}
