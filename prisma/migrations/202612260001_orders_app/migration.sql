-- Suivi des commandes et téléphones prévenus. Deux tables nouvelles : les demandes existantes ne changent pas.
CREATE TABLE "ListingOrder" (
  "requestId" TEXT NOT NULL,
  "declaredAt" TIMESTAMP(3),
  "refusedAt" TIMESTAMP(3),
  "followUpAskedAt" TIMESTAMP(3),
  "archivedAt" TIMESTAMP(3),
  CONSTRAINT "ListingOrder_pkey" PRIMARY KEY ("requestId")
);
ALTER TABLE "ListingOrder" ADD CONSTRAINT "ListingOrder_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AuditRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "PushDevice" (
  "id" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PushDevice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PushDevice_endpoint_key" ON "PushDevice"("endpoint");
CREATE INDEX "PushDevice_userId_idx" ON "PushDevice"("userId");
ALTER TABLE "PushDevice" ADD CONSTRAINT "PushDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
