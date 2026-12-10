CREATE TYPE "MessageOperationStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'FAILED',
    'COMPLETED'
);

CREATE TABLE "MessageOperation" (
    "id" UUID NOT NULL,
    "idempotencyKey" CHAR(64) NOT NULL,
    "conversationId" UUID NOT NULL,
    "requestHash" CHAR(64) NOT NULL,
    "status" "MessageOperationStatus" NOT NULL DEFAULT 'PENDING',
    "effectsAppliedAt" TIMESTAMP(3),
    "leaseExpiresAt" TIMESTAMP(3),
    "leaseVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageOperation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Message" ADD COLUMN "operationId" UUID;

CREATE UNIQUE INDEX "MessageOperation_idempotencyKey_key"
    ON "MessageOperation"("idempotencyKey");
CREATE INDEX "MessageOperation_conversationId_createdAt_idx"
    ON "MessageOperation"("conversationId", "createdAt");
CREATE UNIQUE INDEX "Message_operationId_role_key"
    ON "Message"("operationId", "role");

ALTER TABLE "MessageOperation"
    ADD CONSTRAINT "MessageOperation_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Message"
    ADD CONSTRAINT "Message_operationId_fkey"
    FOREIGN KEY ("operationId") REFERENCES "MessageOperation"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
