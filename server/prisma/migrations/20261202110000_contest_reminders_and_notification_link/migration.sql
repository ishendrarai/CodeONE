ALTER TABLE "notifications"
ADD COLUMN "contest_id" UUID;

CREATE TABLE "contest_reminders" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "contest_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contest_reminders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contest_reminders_user_id_contest_id_key"
ON "contest_reminders"("user_id", "contest_id");

CREATE INDEX "contest_reminders_contest_id_idx"
ON "contest_reminders"("contest_id");

CREATE INDEX "notifications_user_contest_type_idx"
ON "notifications"("user_id", "contest_id", "type");

ALTER TABLE "contest_reminders"
ADD CONSTRAINT "contest_reminders_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "contest_reminders"
ADD CONSTRAINT "contest_reminders_contest_id_fkey"
FOREIGN KEY ("contest_id") REFERENCES "contests"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_contest_id_fkey"
FOREIGN KEY ("contest_id") REFERENCES "contests"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
