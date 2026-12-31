import 'server-only';
import { randomInt } from 'node:crypto';
import { db } from '@/lib/db';
import { privateDigest } from './security';

export const CODE_MINUTES = 5;
// Rangé avec les sessions, sous une empreinte qu'aucun cookie ne peut produire : un code n'ouvre rien sans passer par useLoginCode.
const codeHash = (code: string) => privateDigest(`login-code:${code}`);

/** Code à 8 chiffres pour connecter un téléphone sans y taper le mot de passe. Demandé par un administrateur déjà connecté. */
export async function createLoginCode(userId: string) {
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
  await db.session.create({ data: { tokenHash: codeHash(code), userId, expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000) } });
  return code;
}
/** Échange le code contre l'administrateur. La suppression le rend utilisable une seule fois, même si deux appareils l'envoient ensemble. */
export async function redeemLoginCode(code: string) {
  const row = await db.session.findUnique({ where: { tokenHash: codeHash(code) }, select: { id: true, userId: true, expiresAt: true } });
  if (!row) return null;
  const { count } = await db.session.deleteMany({ where: { id: row.id } });
  return count === 1 && row.expiresAt > new Date() ? row.userId : null;
}
