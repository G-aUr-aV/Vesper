-- Legacy bouts picked the host's canonical rival. Keep that fallback for
-- in-flight rows and bind new guest preferences as part of the seat claim.
ALTER TABLE bouts ADD COLUMN rival TEXT;
