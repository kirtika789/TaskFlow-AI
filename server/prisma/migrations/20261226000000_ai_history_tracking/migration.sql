-- AlterTable
ALTER TABLE "AIHistory" ADD COLUMN     "addedKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "errorCode" VARCHAR(60),
ADD COLUMN     "model" VARCHAR(100);
