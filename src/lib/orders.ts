import { followUpDate } from './listing-follow-up';
import { isComplete, isPaid, LISTING_AUDIT_PRICE, PAYMENT_PREFIX, type ListingAudit } from './listing-audit';

const DAY = 86400000;
/** Délai annoncé au client. Compté depuis le paiement : c'est plus strict que la promesse (7 jours après l'accès co-hôte). */
export const WORK_DAYS = 7;

/** Ce qu'il reste à faire pour une commande, dans l'ordre de la liste. */
export const orderStates = ['check', 'new', 'todo', 'followup', 'waiting', 'done', 'archived'] as const;
export type OrderState = (typeof orderStates)[number];
export type OrderRow = { declaredAt: Date | null; refusedAt: Date | null; followUpAskedAt: Date | null; archivedAt: Date | null };
type OrderInput = { status: string; activities: { action: string; createdAt: Date }[]; order: OrderRow | null; audit: ListingAudit | null };

export function orderState({ status, activities, order, audit }: OrderInput, now = new Date()): OrderState {
  if (order?.archivedAt) return 'archived';
  if (isPaid(activities)) {
    if (status !== 'AUDIT_SENT') return 'todo';
    const due = followUpDate(activities);
    return due && due <= now && isComplete(audit) && !audit.followUp && !order?.followUpAskedAt ? 'followup' : 'done';
  }
  if (order?.declaredAt) return 'check';
  return status === 'AUDIT_SENT' ? 'done' : status === 'NEW' ? 'new' : 'waiting';
}

export function paidAt(activities: { action: string; createdAt: Date }[]) {
  const times = activities.filter(item => item.action.startsWith(PAYMENT_PREFIX)).map(item => item.createdAt.getTime());
  return times.length ? new Date(Math.min(...times)) : null;
}
/** Jours restants pour finir les corrections ; négatif en cas de retard. */
export function daysLeft(activities: { action: string; createdAt: Date }[], now = new Date()) {
  const paid = paidAt(activities);
  return paid ? WORK_DAYS - Math.floor((now.getTime() - paid.getTime()) / DAY) : null;
}

type Message = { name: string; number: string; link: string; score: number | null; complete: boolean; refused: boolean };
const price = LISTING_AUDIT_PRICE;

/** Message WhatsApp prêt à envoyer, dans la langue choisie par le client sur le site. */
export function orderMessage(state: OrderState, locale: string, { name, number, link, score, complete, refused }: Message) {
  if (locale === 'ar') {
    const hello = `مرحباً ${name}،`;
    if (state === 'check') return `${hello} شكراً. نتحقق الآن من تحويلك للطلب ${number}. هل يمكنك أن ترسل لنا وصل التحويل هنا؟`;
    if (state === 'todo') return `${hello} توصلنا بدفعتك (${number}). ${complete ? `هذا تقريرك الكامل: ${link}` : 'فريقنا يُنهي تقريرك وسنرسله لك هنا.'} لنبدأ التصحيحات، أضف COOHOSTY كمضيف مشارك على Airbnb، دون أن تعطينا كلمة مرورك.`;
    if (state === 'done') return `${hello} انتهينا من تصحيح إعلانك (${number}). يمكنك مراجعته الآن على Airbnb. تقريرك هنا: ${link}`;
    if (state === 'followup') return `${hello} مرّ 30 يوماً على تقريرك (${number}). أعد الاختبار مجاناً لترى تقييمك الجديد: ${link}`;
    if (refused) return `${hello} لم يصلنا بعد تحويل ${price} درهم للطلب ${number}. هل يمكنك أن ترسل لنا وصل التحويل؟ معلومات الحساب هنا: ${link}`;
    return `${hello} شكراً لأنك جربت Coohosty Score. ${score === null ? 'نتيجتك هنا' : `تقييم إعلانك هو ${score}/100. نتيجتك هنا`}: ${link}\nهل تريد أن ينجز فريقنا التصحيحات بدلاً منك مقابل ${price} درهماً؟`;
  }
  if (locale === 'en') {
    const hello = `Hello ${name},`;
    if (state === 'check') return `${hello} thank you. We are checking your transfer for order ${number}. Could you send us the receipt here?`;
    if (state === 'todo') return `${hello} we have received your payment (${number}). ${complete ? `Here is your full report: ${link}` : 'Our team is finishing your report and will send it here.'} To start the fixes, please add COOHOSTY as a co-host on Airbnb. You never need to share your password.`;
    if (state === 'done') return `${hello} the fixes on your listing are finished (${number}). You can check it now on Airbnb. Your report is here: ${link}`;
    if (state === 'followup') return `${hello} it has been 30 days since your report (${number}). Take the free test again to see your new score: ${link}`;
    if (refused) return `${hello} we have not received the ${price} MAD transfer for order ${number} yet. Could you send us the receipt? The bank details are here: ${link}`;
    return `${hello} thank you for trying Coohosty Score. ${score === null ? 'Your result is here' : `Your listing scored ${score}/100. Your result is here`}: ${link}\nWould you like our team to make the fixes for you for ${price} MAD?`;
  }
  const hello = `Bonjour ${name},`;
  if (state === 'check') return `${hello} merci. Nous vérifions votre virement pour la commande ${number}. Pouvez-vous nous envoyer le reçu ici ?`;
  if (state === 'todo') return `${hello} nous avons bien reçu votre paiement (${number}). ${complete ? `Voici votre rapport complet : ${link}` : 'Notre équipe termine votre rapport et vous l’envoie ici.'} Pour commencer les corrections, ajoutez COOHOSTY comme co-hôte sur Airbnb. Vous ne donnez jamais votre mot de passe.`;
  if (state === 'done') return `${hello} les corrections de votre annonce sont terminées (${number}). Vous pouvez la vérifier sur Airbnb. Votre rapport est ici : ${link}`;
  if (state === 'followup') return `${hello} votre rapport a 30 jours (${number}). Refaites le test gratuitement pour voir votre nouvelle note : ${link}`;
  if (refused) return `${hello} nous n’avons pas encore reçu le virement de ${price} MAD pour la commande ${number}. Pouvez-vous nous envoyer le reçu ? Les coordonnées bancaires sont ici : ${link}`;
  return `${hello} merci d’avoir testé votre annonce avec Coohosty Score. ${score === null ? 'Votre résultat est ici' : `Votre note est de ${score}/100. Votre résultat est ici`} : ${link}\nVoulez-vous que notre équipe fasse les corrections à votre place pour ${price} MAD ?`;
}

/** « il y a 3 h » : plus simple à lire sur un téléphone qu'une date complète. */
export function since(date: Date, now = new Date()) {
  const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return days < 60 ? `il y a ${days} jour${days > 1 ? 's' : ''}` : date.toLocaleDateString('fr-FR', { timeZone: 'Africa/Casablanca' });
}
