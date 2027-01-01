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

/** Jours d'attente avant d'écrire de nouveau à un client qui n'a pas payé : deux relances, puis on le laisse tranquille. */
export const REMINDER_DAYS = [3, 7] as const;
export const REMINDER_ACTION = 'Relance envoyée';
/** Un contact plus vieux ne se souvient plus de sa note : le relancer ressemblerait à de la publicité. */
const REMINDER_LIMIT = 30;
/**
 * Numéro de la relance à envoyer aujourd'hui (1 ou 2), ou null. Le délai part du dernier message : le premier contact
 * (statut passé de « NEW » à « IN_PROGRESS »), puis chaque relance notée. Sans date connue, on ne relance pas.
 */
export function reminderDue(state: OrderState, activities: { action: string; createdAt: Date }[], createdAt: Date, now = new Date()): 1 | 2 | null {
  if (state !== 'waiting' || now.getTime() - createdAt.getTime() > REMINDER_LIMIT * DAY) return null;
  const sent = activities.filter(item => item.action === REMINDER_ACTION);
  if (sent.length >= REMINDER_DAYS.length) return null;
  const contacts = (sent.length ? sent : activities.filter(item => item.action.startsWith('NEW → '))).map(item => item.createdAt.getTime());
  if (!contacts.length || now.getTime() - Math.max(...contacts) < REMINDER_DAYS[sent.length] * DAY) return null;
  return sent.length ? 2 : 1;
}

/** Message de relance, court et sans pression. La deuxième relance est toujours la dernière, et elle le dit. */
export function reminderMessage(step: 1 | 2, locale: string, { name, link, score, fix }: { name: string; link: string; score: number | null; fix: string }) {
  if (locale === 'ar') return step === 1
    ? `مرحباً ${name}، هل تمكنت من الاطلاع على نتيجة إعلانك؟ ${score === null ? '' : `تقييمه ${score}/100. `}التصحيح الأول مجاني، وهو هنا: ${link}\nإذا كان لديك سؤال، فأنا هنا للإجابة.`
    : `مرحباً ${name}، هذه رسالتي الأخيرة بخصوص إعلانك. نتيجتك ما زالت متاحة هنا: ${link}\nإذا أردت أن ننجز التصحيحات بدلاً منك مقابل ${price} درهماً، فيكفي أن تجيبني بـ«نعم». وإلا فلن أراسلك مجدداً بهذا الشأن.`;
  if (locale === 'en') return step === 1
    ? `Hello ${name}, did you have time to look at your listing result? ${score === null ? '' : `It scored ${score}/100. `}The first fix is free and it is here: ${link}\nIf you have a question, I am happy to answer.`
    : `Hello ${name}, this is my last message about your listing. Your result is still here: ${link}\nIf you would like us to make the fixes for you for ${price} MAD, just reply “yes”. Otherwise I will not write to you about it again.`;
  return step === 1
    ? `Bonjour ${name}, avez-vous eu le temps de regarder le résultat de votre annonce ? ${score === null ? '' : `Sa note est de ${score}/100. `}La première correction est gratuite${fix ? ` (${fix.toLowerCase()})` : ''}, elle est ici : ${link}\nSi vous avez une question, je vous réponds avec plaisir.`
    : `Bonjour ${name}, c’est mon dernier message au sujet de votre annonce. Votre résultat est toujours ici : ${link}\nSi vous voulez que nous fassions les corrections à votre place pour ${price} MAD, répondez simplement « oui ». Sinon, je ne vous écrirai plus à ce sujet.`;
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
