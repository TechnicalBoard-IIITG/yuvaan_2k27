-- CreateEnum
CREATE TYPE "InquiryStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'RESOLVED');

-- AlterTable
ALTER TABLE "contact_inquiries" ADD COLUMN     "status" "InquiryStatus" NOT NULL DEFAULT 'NEW';
