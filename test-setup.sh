#!/usr/bin/env bash
# Seeds puzzles, investigation sites and quests around a home location in Eindhoven.
# Order: puzzles -> investigation sites -> quests (quests reference the other two by ID).
#
# Usage:
#   ADMIN_PASSWORD=... ./test-setup.sh
#   ADMIN_PASSWORD=... HOME_LAT=51.45 HOME_LNG=5.48 ./test-setup.sh
#   ADMIN_PASSWORD=... BASE_URL=http://localhost:8000 ./test-setup.sh
#
# Requires: curl, jq, bc

set -euo pipefail

# Backend/app.js:          app.use("/api", apiRouter)
# Backend/routes/index.js: router.use("/user" | "/admin" | "/puzzle" | "/investigation-site" | "/quest", ...)
BASE_URL="${BASE_URL:-https://city-detective-quest-be.vercel.app}"
API="$BASE_URL/api"

USER_URL="$API/user"
ADMIN_URL="$API/admin"
PUZZLE_URL="$API/puzzle"
SITE_URL="$API/investigation-site"
QUEST_URL="$API/quest"

HOME_LAT="${HOME_LAT:-51.4416}"   # replace with your home latitude
HOME_LNG="${HOME_LNG:-5.4697}"    # replace with your home longitude
ADMIN_EMAIL="${ADMIN_EMAIL:-admin}"
: "${ADMIN_PASSWORD:?Set ADMIN_PASSWORD, e.g. ADMIN_PASSWORD=... ./test-setup.sh}"

for cmd in curl jq bc; do
  command -v "$cmd" >/dev/null || { echo "Missing dependency: $cmd" >&2; exit 1; }
done

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

# post <url> <json>  -> prints the created _id, exits on failure
post() {
  local url="$1" body="$2" response id
  response=$(curl -s -m 40 -X POST "$url" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d "$body")
  id=$(echo "$response" | jq -r '._id // empty' 2>/dev/null || true)
  if [[ -z "$id" ]]; then
    echo "POST $url failed: $response" >&2
    exit 1
  fi
  echo "$id"
}

# offset <base> <delta>  -> base + delta
offset() { echo "$1 + $2" | bc -l; }

# ---------------------------------------------------------------------------
# 0. Login
# ---------------------------------------------------------------------------

echo "Logging in via $ADMIN_URL/login ..."
TOKEN=$(curl -s -m 30 -X POST "$ADMIN_URL/login" \
  -H "Content-Type: application/json" \
  -d "$(jq -n --arg e "$ADMIN_EMAIL" --arg p "$ADMIN_PASSWORD" '{email:$e,password:$p}')" \
  | jq -r '.adminToken // empty')

if [[ -z "$TOKEN" ]]; then
  echo "Login failed. Check ADMIN_EMAIL / ADMIN_PASSWORD." >&2
  exit 1
fi
echo "Login OK"

# ---------------------------------------------------------------------------
# 1. Puzzles
# ---------------------------------------------------------------------------

echo "Creating puzzles ..."

P1=$(post "$PUZZLE_URL" '{
  "title": "The Missing Ledger",
  "description": "Find the year carved above the entrance.",
  "storyContext": "A ledger vanished from the old trading house.",
  "type": "riddle",
  "difficulty": "easy",
  "status": "active",
  "hints": [{"level": 1, "text": "Look up, not down.", "penaltyScore": 10}],
  "expectedSolution": {"answer": "1900"},
  "validation": {"type": "exact"},
  "scoring": {"baseScore": 100}
}')
echo "  puzzle 1: $P1"

P2=$(post "$PUZZLE_URL" '{
  "title": "Cipher at the Canal",
  "description": "Decode the message on the plaque: KHOOR.",
  "type": "cipher",
  "difficulty": "medium",
  "status": "active",
  "hints": [{"level": 1, "text": "Caesar shift of 3.", "penaltyScore": 15}],
  "expectedSolution": {"answer": "HELLO"},
  "validation": {"type": "exact"},
  "scoring": {"baseScore": 150}
}')
echo "  puzzle 2: $P2"

P3=$(post "$PUZZLE_URL" '{
  "title": "Whispers in the Park",
  "description": "Count the benches around the pond.",
  "type": "logic",
  "difficulty": "hard",
  "status": "active",
  "expectedSolution": {"answer": "12"},
  "validation": {"type": "exact"},
  "scoring": {"baseScore": 200}
}')
echo "  puzzle 3: $P3"

P4=$(post "$PUZZLE_URL" '{
  "title": "The Last Signal",
  "description": "Scan the QR code on the lamp post and enter the word it shows.",
  "type": "qr",
  "difficulty": "easy",
  "status": "active",
  "expectedSolution": {"answer": "lantern"},
  "validation": {"type": "contains"},
  "scoring": {"baseScore": 100}
}')
echo "  puzzle 4: $P4"

# ---------------------------------------------------------------------------
# 2. Investigation sites (offsets from home, radius in meters)
#    0.001 deg lat ~ 111 m, 0.001 deg lng ~ 69 m at Eindhoven's latitude
# ---------------------------------------------------------------------------

echo "Creating investigation sites around ($HOME_LAT, $HOME_LNG) ..."

site_json() {  # title, lat, lng, radius
  jq -n --arg t "$1" --argjson lat "$2" --argjson lng "$3" --argjson r "$4" \
    '{title:$t, lat:$lat, lng:$lng, radius:$r}'
}

S1=$(post "$SITE_URL" "$(site_json "Old Trading House" "$(offset "$HOME_LAT" 0.0020)" "$HOME_LNG" 50)")
echo "  site 1: $S1"
S2=$(post "$SITE_URL" "$(site_json "Canal Bridge" "$HOME_LAT" "$(offset "$HOME_LNG" 0.0035)" 60)")
echo "  site 2: $S2"
S3=$(post "$SITE_URL" "$(site_json "Pond Park" "$(offset "$HOME_LAT" -0.0025)" "$(offset "$HOME_LNG" -0.0020)" 75)")
echo "  site 3: $S3"
S4=$(post "$SITE_URL" "$(site_json "Lamp Post Square" "$(offset "$HOME_LAT" 0.0010)" "$(offset "$HOME_LNG" -0.0030)" 40)")
echo "  site 4: $S4"

# ---------------------------------------------------------------------------
# 3. Quests (each links a puzzle to a site)
# ---------------------------------------------------------------------------

echo "Creating quests ..."

quest_json() {  # title, description, puzzleId, siteId
  jq -n --arg t "$1" --arg d "$2" --arg p "$3" --arg s "$4" \
    '{title:$t, description:$d, puzzle:$p, investigationSite:$s}'
}

Q1=$(post "$QUEST_URL" "$(quest_json "The Missing Ledger" "A ledger has vanished. Start at the old trading house." "$P1" "$S1")")
echo "  quest 1: $Q1"
Q2=$(post "$QUEST_URL" "$(quest_json "Cipher at the Canal" "A coded plaque hides a secret by the water." "$P2" "$S2")")
echo "  quest 2: $Q2"
Q3=$(post "$QUEST_URL" "$(quest_json "Whispers in the Park" "Something is being whispered near the pond." "$P3" "$S3")")
echo "  quest 3: $Q3"
Q4=$(post "$QUEST_URL" "$(quest_json "The Last Signal" "Follow the final signal to the lamp post." "$P4" "$S4")")
echo "  quest 4: $Q4"

# ---------------------------------------------------------------------------
# 4. Verify
# ---------------------------------------------------------------------------

echo "Quests now on the server:"
curl -s -m 40 "$QUEST_URL" \
  | jq '.[] | {title, site: .investigationSite.title, lat: .investigationSite.lat, lng: .investigationSite.lng}'

echo "Done."
