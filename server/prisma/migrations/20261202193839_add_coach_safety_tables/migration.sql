-- CreateEnum
CREATE TYPE "coach_message_role" AS ENUM ('user', 'assistant');

-- CreateEnum
CREATE TYPE "coach_usage_status" AS ENUM ('success', 'rate_limited', 'blocked');

-- CreateTable
CREATE TABLE "coach_conversations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "coach_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" "coach_message_role" NOT NULL,
    "content" TEXT NOT NULL,
    "tokens_used" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_usage_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "conversation_id" UUID,
    "endpoint" VARCHAR(150) NOT NULL,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "status" "coach_usage_status" NOT NULL,
    "latency_ms" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_coach_conversations_user_updated" ON "coach_conversations"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "idx_coach_messages_conversation_created" ON "coach_messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_coach_usage_user_created" ON "coach_usage_logs"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "coach_usage_logs_conversation_id_idx" ON "coach_usage_logs"("conversation_id");

-- AddForeignKey
ALTER TABLE "coach_conversations" ADD CONSTRAINT "coach_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_messages" ADD CONSTRAINT "coach_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "coach_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_usage_logs" ADD CONSTRAINT "coach_usage_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_usage_logs" ADD CONSTRAINT "coach_usage_logs_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "coach_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
