-- Additive: saved website pictures, one per link. Base64 text so backups stay plain JSON.
CREATE TABLE "TechnologyPreview" (
    "urlKey" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'captured',
    "image" TEXT NOT NULL DEFAULT '',
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TechnologyPreview_pkey" PRIMARY KEY ("urlKey"),
    CONSTRAINT "TechnologyPreview_status_check" CHECK ("status" IN ('working', 'ready', 'unavailable'))
);
