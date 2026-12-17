-- Solution Design sandbox: additive tables only; no existing table changes.
CREATE TABLE "DesignNotebook" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "color" TEXT NOT NULL DEFAULT 'teal',
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DesignNotebook_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DesignSection" (
    "id" TEXT NOT NULL,
    "notebookId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'teal',
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DesignSection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DesignPage" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "content" JSONB NOT NULL DEFAULT '{}',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DesignPage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DesignSection_notebookId_position_idx" ON "DesignSection"("notebookId", "position");
CREATE INDEX "DesignPage_sectionId_position_idx" ON "DesignPage"("sectionId", "position");

ALTER TABLE "DesignSection" ADD CONSTRAINT "DesignSection_notebookId_fkey" FOREIGN KEY ("notebookId") REFERENCES "DesignNotebook"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DesignPage" ADD CONSTRAINT "DesignPage_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "DesignSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
