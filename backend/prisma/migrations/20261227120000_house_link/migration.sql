-- Les conditions de la maison : garantie à la remise, intervalle de révision. Vides, elles ne promettent rien (ADR-0026).
ALTER TABLE "Issuer" ADD COLUMN "warrantyMonths" INTEGER;
ALTER TABLE "Issuer" ADD COLUMN "serviceYears" INTEGER;

-- Le propriétaire laisse son contact à la maison, pièce par pièce. Non par défaut, et remis à non à chaque cession.
ALTER TABLE "Asset" ADD COLUMN "houseContact" BOOLEAN NOT NULL DEFAULT false;

-- La date de retour, quand la maison en donne une.
ALTER TABLE "ServiceRequest" ADD COLUMN "dueBack" TIMESTAMP(3);

-- Le code de secours : seule son empreinte est gardée (ADR-0027).
ALTER TABLE "User" ADD COLUMN "recoveryHash" TEXT;
