-- Weighted community upvotes and downvotes for bounty claims.
-- Independent of onchain bounty settlement voting.

CREATE TABLE IF NOT EXISTS "ClaimVotes" (
    "claim_id" INTEGER NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "value" INTEGER NOT NULL,
    "weight" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    CONSTRAINT "ClaimVotes_pkey"
        PRIMARY KEY ("claim_id", "chain_id", "address"),

    CONSTRAINT "ClaimVotes_value_check"
        CHECK ("value" IN (-1, 1)),

    CONSTRAINT "ClaimVotes_weight_check"
        CHECK ("weight" BETWEEN 1 AND 10),

    CONSTRAINT "ClaimVotes_address_check"
        CHECK ("address" ~ '^0x[0-9a-f]{40}$'),

    CONSTRAINT "ClaimVotes_claim_fkey"
        FOREIGN KEY ("claim_id", "chain_id")
        REFERENCES "Claims" ("id", "chain_id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ClaimVotes_address_idx"
    ON "ClaimVotes" ("address");
