CREATE TYPE "ImageGenerationOperationStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'GENERATED',
    'FAILED',
    'COMPLETED'
);

ALTER TABLE "Message"
    ADD COLUMN "imageUrl" TEXT,
    ADD COLUMN "imageMimeType" TEXT;

CREATE TABLE "ImageGenerationOperation" (
    "id" UUID NOT NULL,
    "idempotencyKey" CHAR(64) NOT NULL,
    "requestHash" CHAR(64) NOT NULL,
    "conversationId" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "status" "ImageGenerationOperationStatus" NOT NULL DEFAULT 'PENDING',
    "imageUrl" TEXT,
    "imageMimeType" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "leaseVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImageGenerationOperation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ImageGenerationOperation_idempotencyKey_key"
    ON "ImageGenerationOperation"("idempotencyKey");
CREATE UNIQUE INDEX "ImageGenerationOperation_messageId_key"
    ON "ImageGenerationOperation"("messageId");
CREATE INDEX "ImageGenerationOperation_conversationId_createdAt_idx"
    ON "ImageGenerationOperation"("conversationId", "createdAt");

ALTER TABLE "ImageGenerationOperation"
    ADD CONSTRAINT "ImageGenerationOperation_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ImageGenerationOperation"
    ADD CONSTRAINT "ImageGenerationOperation_messageId_fkey"
    FOREIGN KEY ("messageId") REFERENCES "Message"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
