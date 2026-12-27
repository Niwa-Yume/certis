-- Un détaillant remet les pièces que la maison lui confie (ADR-0029). Le jeton de son lien n'est gardé qu'en empreinte.
CREATE TABLE "Retailer" (
    "id" TEXT NOT NULL,
    "issuerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "tokenHash" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Retailer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Retailer_tokenHash_key" ON "Retailer"("tokenHash");
CREATE INDEX "Retailer_issuerId_idx" ON "Retailer"("issuerId");
CREATE INDEX "Retailer_userId_idx" ON "Retailer"("userId");
ALTER TABLE "Retailer" ADD CONSTRAINT "Retailer_issuerId_fkey" FOREIGN KEY ("issuerId") REFERENCES "Issuer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Retailer" ADD CONSTRAINT "Retailer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- En stock : le détaillant à qui la pièce est confiée. Remise : celui qui l'a remise.
ALTER TABLE "Asset" ADD COLUMN "retailerId" TEXT;
CREATE INDEX "Asset_retailerId_idx" ON "Asset"("retailerId");
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_retailerId_fkey" FOREIGN KEY ("retailerId") REFERENCES "Retailer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
