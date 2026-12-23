-- Coohosty Score : la note s'affiche avant le contact. Une demande sans accord est permise seulement si elle ne garde aucune donnée personnelle.
ALTER TABLE "AuditRequest" DROP CONSTRAINT "AuditRequest_consent_check";
ALTER TABLE "AuditRequest" ADD CONSTRAINT "AuditRequest_consent_check" CHECK (
  "consent" = TRUE OR ("source" = 'listing-audit' AND "fullName" = 'Sans contact' AND "phone" = '' AND "email" = '')
);
