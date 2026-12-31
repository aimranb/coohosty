/**
 * Frais de service Airbnb pour un logement (airbnb.com, aide 1857, lu le 31 décembre 2026).
 * Depuis 2026, presque tous les hôtes paient des frais uniques : le prix saisi est celui que paie le voyageur.
 * Avec les anciens frais partagés, Airbnb ajoute 14,1 à 16,5 % au prix saisi, et retient 3 % à l'hôte.
 * La TVA peut s'ajouter selon le pays : les montants reçus sont donc arrondis et annoncés « environ ».
 */
export const airbnbFees = { single: 15.5, splitHost: 3, splitGuest: 15 };
const round10 = (value: number) => Math.round(value / 10) * 10;
/** À partir du prix payé par le voyageur : ce qu'il faut saisir selon les frais du compte, et ce que l'hôte reçoit. */
export const feePrices = (guest: number) => ({
  guest, enter: guest, enterSplit: round10(guest / (1 + airbnbFees.splitGuest / 100)), receive: round10(guest * (1 - airbnbFees.single / 100)),
});
export type FeePrices = ReturnType<typeof feePrices>;
