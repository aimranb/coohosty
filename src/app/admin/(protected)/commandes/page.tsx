import type { Metadata } from 'next';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { OrderActions } from '@/components/admin/order-actions';
import { LoginCode } from '@/components/admin/login-code';
import { PhoneSetup } from '@/components/admin/phone-setup';
import { DeleteOrders } from '@/components/admin/delete-orders';
import { LiveOrders } from '@/components/admin/live-orders';
import styles from '@/components/admin/orders.module.css';
import { db } from '@/lib/db';
import { since, type OrderState } from '@/lib/orders';
import { requireAdmin } from '@/server/auth';
import { listOrders, listRemovable, type OrderCardData } from '@/server/orders';
import { pushKeys } from '@/server/push';

export const metadata: Metadata = { title: 'Commandes · COOHOSTY' };

const sections: { state: OrderState | 'reminder'; title: string; help: string; closed?: true }[] = [
  { state: 'check', title: 'Virements à vérifier', help: 'Le client dit avoir payé. Regardez votre banque avant de confirmer.' },
  { state: 'new', title: 'Nouveaux clients', help: 'Écrivez-leur vite : ils viennent de voir leur note.' },
  { state: 'todo', title: 'Payées, à faire', help: '7 jours pour finir, comptés depuis le paiement.' },
  { state: 'followup', title: 'Suivi à 30 jours', help: 'Le deuxième test est gratuit pour eux. Proposez-le.' },
  { state: 'reminder', title: 'À relancer aujourd’hui', help: 'Ils ont vu leur note, mais n’ont pas payé. Deux relances au plus.' },
  { state: 'waiting', title: 'En attente de paiement', help: 'Vous leur avez écrit. Le virement n’est pas arrivé.' },
  { state: 'done', title: 'Terminées', help: '', closed: true },
  { state: 'archived', title: 'Classées', help: '', closed: true },
];

/** Ce que le site a vu en relisant l'annonce d'un client, une fois par semaine. */
function Watch({ watch }: { watch: NonNullable<OrderCardData['watch']> }) {
  return <div className={styles.watch} data-alert={watch.alert ? true : undefined}>
    <strong>{watch.alert ?? `Annonce relue ${since(new Date(watch.checkedAt))}`}</strong>
    {watch.news.length > 0 && <p>{watch.news.join(' · ')}</p>}
    {watch.done.length > 0 && <p>Corrigé : {watch.done.join(', ')}</p>}
    {watch.left.length > 0 && <p>Reste à faire : {watch.left.join(', ')}</p>}
  </div>;
}

function Deadline({ days }: { days: number | null }) {
  if (days === null) return null;
  const text = days < 0 ? `En retard de ${-days} jour${days < -1 ? 's' : ''}` : days === 0 ? 'À finir aujourd’hui' : `Reste ${days} jour${days > 1 ? 's' : ''}`;
  return <span className={styles.deadline} data-late={days <= 2 || undefined}>{text}</span>;
}

function OrderCard({ order }: { order: OrderCardData }) {
  return <li className={styles.card} id={order.id} data-state={order.state}>
    <div className={styles.top}><h3>{order.name}</h3>{order.refused ? <span className={styles.deadline} data-late>Virement non reçu</span> : <Deadline days={order.daysLeft}/>}</div>
    <p className={styles.meta}>{[order.number, since(order.since), order.score === null ? 'Note à terminer' : `Note ${order.score}/100`].join(' · ')}</p>
    {(order.title || order.place) && <p className={styles.listing}>{order.title}{order.title && order.place ? ' · ' : ''}{order.place}</p>}
    {order.watch && order.state !== 'archived' && <Watch watch={order.watch}/>}
    <OrderActions id={order.id} state={order.state} phone={order.phone} message={order.message} doneMessage={order.doneMessage} reminder={order.reminder} reminderText={order.reminderText}/>
    <p className={styles.links}><Link href={`/admin/requests/${order.id}`}>Fiche et rapport</Link>{order.url && <a href={order.url} target="_blank" rel="noopener noreferrer">Annonce<ExternalLink size={13} aria-hidden="true"/></a>}<a href={order.link} target="_blank" rel="noopener noreferrer">Page du client<ExternalLink size={13} aria-hidden="true"/></a></p>
  </li>;
}

async function devices(userId: string) {
  try { return await db.pushDevice.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { id: true, label: true, endpoint: true } }); } catch { return null; }
}

/** L'application de l'équipe : ce qu'il reste à faire, commande par commande. */
export default async function OrdersPage() {
  const user = await requireAdmin();
  const [{ orders, tracking }, phones] = await Promise.all([listOrders(), devices(user.id)]);
  const removable = tracking ? await listRemovable() : [];
  const todo = orders.filter(order => order.reminder || ['check', 'new', 'todo', 'followup'].includes(order.state)).length;
  return <div className={styles.page}>
    <LiveOrders/>
    <header className={styles.heading}><h1>Commandes</h1><p>{todo ? `${todo} chose${todo > 1 ? 's' : ''} à faire` : 'Rien à faire pour le moment'}</p></header>
    {!tracking || !phones ? <p className={styles.notice} role="alert">Le suivi n’est pas encore prêt dans la base de données. Relancez le déploiement dans Vercel, puis rouvrez cette page.</p>
      : <PhoneSetup publicKey={pushKeys().publicKey} devices={phones}/>}
    <LoginCode/>
    {!orders.length && <p className={styles.empty}>Les clients qui laissent leur numéro après leur note apparaîtront ici.</p>}
    {sections.map(({ state, title, help, closed }) => {
      const rows = orders.filter(order => (order.reminder ? 'reminder' : order.state) === state);
      if (!rows.length) return null;
      // La plus ancienne d'abord pour le travail à finir ; la plus récente d'abord pour les clients.
      if (state === 'todo' || state === 'check') rows.sort((a, b) => a.since.getTime() - b.since.getTime());
      const list = <ul>{rows.map(order => <OrderCard key={order.id} order={order}/>)}</ul>;
      if (closed) return <details key={state} className={styles.section}><summary>{title}<span>{rows.length}</span></summary>{list}</details>;
      return <section key={state} className={styles.section} aria-labelledby={`orders-${state}`}><h2 id={`orders-${state}`}>{title}<span>{rows.length}</span></h2><p className={styles.help}>{help}</p>{list}</section>;
    })}
    {removable.length > 0 && <DeleteOrders rows={removable.map(({ createdAt, ...row }) => ({ ...row, date: createdAt.toLocaleDateString('fr-FR', { timeZone: 'Africa/Casablanca' }) }))}/>}
  </div>;
}
