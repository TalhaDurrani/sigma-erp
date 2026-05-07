-- CreateEnum
CREATE TYPE "ProvisionStatus" AS ENUM ('PENDING', 'PROVISIONING', 'READY', 'FAILED');

-- AlterEnum
ALTER TYPE "OrgStatus" ADD VALUE 'ARCHIVED';

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "provisionStatus" "ProvisionStatus" NOT NULL DEFAULT 'READY',
ADD COLUMN "provisionError" TEXT,
ADD COLUMN "archivedAt" TIMESTAMP(3);
