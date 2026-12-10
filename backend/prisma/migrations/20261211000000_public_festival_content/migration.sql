-- AlterTable
ALTER TABLE "events" ADD COLUMN     "festivalDay" INTEGER,
ADD COLUMN     "registrationLabel" TEXT,
ADD COLUMN     "rules" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "shortDescription" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "teamSize" TEXT,
ADD COLUMN     "timeLabel" TEXT;

-- AlterTable
ALTER TABLE "factions" ADD COLUMN     "element" TEXT,
ADD COLUMN     "pointsHighlight" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tagline" TEXT;

-- AlterTable
ALTER TABLE "gallery_images" ALTER COLUMN "imageUrl" DROP NOT NULL;

-- AlterTable
ALTER TABLE "merchandise" ADD COLUMN     "tag" TEXT;

-- AlterTable
ALTER TABLE "sponsors" ADD COLUMN     "category" TEXT,
ADD COLUMN     "placeholderView" TEXT;

-- AlterTable
ALTER TABLE "team_members" ADD COLUMN     "ability" TEXT,
ADD COLUMN     "alias" TEXT,
ADD COLUMN     "character" TEXT,
ADD COLUMN     "statusLabel" TEXT,
ADD COLUMN     "threat" TEXT;

-- AlterTable
ALTER TABLE "teams" ADD COLUMN     "accent" TEXT,
ADD COLUMN     "color" TEXT,
ADD COLUMN     "factionLabel" TEXT,
ADD COLUMN     "symbol" TEXT;

-- CreateTable
CREATE TABLE "programme_slots" (
    "id" TEXT NOT NULL,
    "view" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "timeLabel" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "eventId" TEXT,

    CONSTRAINT "programme_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_channels" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "contact_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inquiry_categories" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "inquiry_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixture_imports" (
    "key" TEXT NOT NULL,

    CONSTRAINT "fixture_imports_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "programme_slots_view_day_sortOrder_idx" ON "programme_slots"("view", "day", "sortOrder");

-- AddForeignKey
ALTER TABLE "programme_slots" ADD CONSTRAINT "programme_slots_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

