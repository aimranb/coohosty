/**
 * Numéro au format de WhatsApp : l'indicatif du pays, sans « + » ni « 0 ».
 * Au Maroc, beaucoup de clients écrivent 06… ou 07… : sans cette correction, le lien n'ouvre pas la bonne conversation.
 */
export function whatsappNumber(phone: string) {
  const international = /^\s*(?:\+|00)/.test(phone);
  const digits = phone.replace(/\D/g, '').replace(/^00/, '');
  // « +212 0612… » : le zéro local laissé après l'indicatif.
  if (/^2120[5-8]\d{8}$/.test(digits)) return `212${digits.slice(4)}`;
  if (international) return digits;
  if (/^0[5-8]\d{8}$/.test(digits)) return `212${digits.slice(1)}`;
  if (/^[5-8]\d{8}$/.test(digits)) return `212${digits}`;
  return digits;
}
