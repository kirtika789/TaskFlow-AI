-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "completedBy" UUID;

-- CreateIndex
CREATE INDEX "Task_completedBy_idx" ON "Task"("completedBy");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_completedBy_fkey" FOREIGN KEY ("completedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Fills in finished tasks from the activity history, where it recorded who finished them.
UPDATE "Task" SET "completedBy" = moved."userId"
FROM (
  SELECT DISTINCT ON ("taskId") "taskId", "userId"
  FROM "ActivityLog"
  WHERE action = 'task.moved' AND metadata->>'to' = 'DONE'
  ORDER BY "taskId", "createdAt" DESC
) AS moved
WHERE "Task".id = moved."taskId" AND "Task".status = 'DONE';
