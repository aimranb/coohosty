import 'server-only';
import { createECDH, hkdfSync } from 'node:crypto';
import webpush from 'web-push';
import { z } from 'zod';
import { site } from '@/config/site';
import { db } from '@/lib/db';
import { secret } from './security';

const ORDER = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
let keys: { publicKey: string; privateKey: string } | null = null;
/**
 * Clés des notifications, calculées à partir de AUTH_SECRET : aucun réglage de plus dans Vercel.
 * Si AUTH_SECRET change, le téléphone s'abonne de nouveau quand l'application s'ouvre.
 */
export function pushKeys() {
  if (keys) return keys;
  const bytes = Buffer.from(hkdfSync('sha256', secret(), 'coohosty', 'web-push-vapid-v1', 48));
  const scalar = BigInt(`0x${bytes.toString('hex')}`) % (ORDER - BigInt(1)) + BigInt(1);
  const privateKey = Buffer.from(scalar.toString(16).padStart(64, '0'), 'hex');
  const curve = createECDH('prime256v1');
  curve.setPrivateKey(privateKey);
  keys = { publicKey: curve.getPublicKey().toString('base64url'), privateKey: privateKey.toString('base64url') };
  return keys;
}

// Services de notification des navigateurs. Le serveur n'envoie rien à une autre adresse.
const HOSTS = /(?:^|\.)(?:fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export const deviceSchema = z.object({
  endpoint: z.url().max(1000).refine(value => { const url = new URL(value); return url.protocol === 'https:' && !url.port && HOSTS.test(url.hostname); }),
  keys: z.object({ p256dh: z.string().regex(/^[\w-]{80,100}=*$/), auth: z.string().regex(/^[\w-]{16,40}=*$/) }),
});
export function deviceLabel(agent: string) {
  const system = /iPhone|iPad/.test(agent) ? 'iPhone' : /Android/.test(agent) ? 'Android' : /Windows/.test(agent) ? 'Windows' : /Mac OS/.test(agent) ? 'Mac' : 'Appareil';
  const browser = /Edg/.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /SamsungBrowser/.test(agent) ? 'Samsung Internet' : /Firefox/.test(agent) ? 'Firefox' : /Chrome|CriOS/.test(agent) ? 'Chrome' : /Safari/.test(agent) ? 'Safari' : '';
  return browser ? `${system} · ${browser}` : system;
}

export type Notice = { title: string; body: string; url: string; tag: string };
/** Envoie une notification aux téléphones enregistrés. Une panne ici ne bloque jamais une demande de client. */
export async function sendPush(notice: Notice, deviceId?: string) {
  let sent = 0;
  try {
    const devices = await db.pushDevice.findMany({ where: deviceId ? { id: deviceId } : {}, take: 20 });
    const { publicKey, privateKey } = pushKeys();
    await Promise.all(devices.map(async device => {
      try {
        await webpush.sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, JSON.stringify(notice),
          { TTL: 86400, urgency: 'high', timeout: 6000, vapidDetails: { subject: `mailto:${site.email}`, publicKey, privateKey } });
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // 404 et 410 : l'application a été supprimée du téléphone.
        if (status === 404 || status === 410) await db.pushDevice.deleteMany({ where: { id: device.id } });
        else console.error('Push notification failed', { device: device.id, status: status ?? 'network' });
      }
    }));
  } catch (error) { console.error('Push notifications unavailable', error instanceof Error ? error.name : 'Error'); }
  return sent;
}
