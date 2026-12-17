import 'server-only';
import type { PaymentDetails } from '@/components/listing-audit/listing-audit-form';

/** Coordonnées du virement, ajoutées dans Vercel (PAYMENT_RIB, PAYMENT_BENEFICIARY, PAYMENT_BANK). */
export function paymentDetails(): PaymentDetails {
  const rib = process.env.PAYMENT_RIB?.trim(), beneficiary = process.env.PAYMENT_BENEFICIARY?.trim();
  if (!rib || !beneficiary) return null;
  return { rib, beneficiary, bank: process.env.PAYMENT_BANK?.trim() ?? '' };
}
