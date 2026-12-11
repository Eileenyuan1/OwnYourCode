-- #27: pin each import to one commit. Rows imported before this have no SHA, so they
-- get an empty one; re-importing such a repo fills it. New rows must always set it.
ALTER TABLE "Repo" ADD COLUMN "commitSha" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Repo" ALTER COLUMN "commitSha" DROP DEFAULT;
