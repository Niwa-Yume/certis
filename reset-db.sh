#!/usr/bin/env bash
# Certis: wipe the ONLINE (Neon) DB and re-seed it. Run from backend/.
# Does NOT read backend/.env, so it can't hit your local DB by mistake.
# Pass the production values (same as Render) on the command line, see usage below.
set -euo pipefail

for v in DATABASE_URL JWT_SECRET ECDSA_PRIVATE_KEY KEY_ENCRYPTION_KEY DEMO_ISSUER_PASSWORD DEMO_OWNER_PASSWORD; do
  [ -n "${!v:-}" ] || { echo "Missing $v (pass the production value)"; exit 1; }
done
export DEMO_HOUSE_FILE="${DEMO_HOUSE_FILE:-demo-house.ap.json}"

host=$(printf '%s' "$DATABASE_URL" | sed -E 's#^[^@]*@([^/:?]+).*#\1#')
echo "Target DB: $host"
read -r -p "Is this your Neon prod DB? Type EFFACER to wipe it and re-seed: " ok
[ "$ok" = "EFFACER" ] || { echo "Cancelled."; exit 1; }

npx prisma migrate deploy

echo 'TRUNCATE "AnchorLeaf", "Anchor", "Event", "AuthNonce", "Asset", "IssuerKey", "User", "Issuer" CASCADE;' \
  | npx prisma db execute --stdin --url "$DATABASE_URL"

npx prisma db seed
