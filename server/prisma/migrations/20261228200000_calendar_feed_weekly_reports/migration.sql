-- AlterTable
ALTER TABLE "User" ADD COLUMN     "calendarTokenHash" CHAR(64);

-- CreateTable
CREATE TABLE "WeeklyReport" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "createdBy" UUID,
    "stats" JSONB NOT NULL,
    "content" JSONB NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WeeklyReport_projectId_createdAt_idx" ON "WeeklyReport"("projectId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "WeeklyReport_createdBy_idx" ON "WeeklyReport"("createdBy");

-- CreateIndex
CREATE UNIQUE INDEX "User_calendarTokenHash_key" ON "User"("calendarTokenHash");

-- AddForeignKey
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
