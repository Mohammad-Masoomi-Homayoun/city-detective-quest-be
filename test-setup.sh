#!/usr/bin/env bash
# Seeds puzzles, investigation sites and quests at landmarks inside the
# Eindhoven Ring (city centre). Coordinates come from OpenStreetMap.
# Order: puzzles -> investigation sites -> quests (quests reference the other two by ID).
#
# Usage:
#   ADMIN_PASSWORD=... ./test-setup.sh
#   ADMIN_PASSWORD=... BASE_URL=http://localhost:8000 ./test-setup.sh
#
# Requires: curl, jq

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

ADMIN_EMAIL="${ADMIN_EMAIL:-admin}"
: "${ADMIN_PASSWORD:?Set ADMIN_PASSWORD, e.g. ADMIN_PASSWORD=... ./test-setup.sh}"

for cmd in curl jq; do
  command -v "$cmd" >/dev/null || { echo "Missing dependency: $cmd" >&2; exit 1; }
done

# ---------------------------------------------------------------------------
# Seed data: one entry per landmark inside the Ring.
# Each entry has a site, a puzzle and a quest that links them.
# ---------------------------------------------------------------------------

SEED=$(cat <<'JSON'
[
  {
    "site": { "title": "Markt", "lat": 51.4392891, "lng": 5.4785240, "radius": 60 },
    "puzzle": {
      "title": "The Market Cipher",
      "description": "A note pinned to a market stall reads: PDUNW. Decode it.",
      "storyContext": "A merchant left a coded message before disappearing from the square.",
      "type": "cipher",
      "difficulty": "easy",
      "status": "active",
      "hints": [{ "level": 1, "text": "Shift each letter back by 3.", "penaltyScore": 10 }],
      "expectedSolution": { "answer": "MARKT" },
      "validation": { "type": "exact" },
      "scoring": { "baseScore": 100 }
    },
    "quest": {
      "title": "The Vanishing Merchant",
      "description": "Start on the Markt and decode the merchant's last message."
    }
  },
  {
    "site": { "title": "Sint-Catharinakerk", "lat": 51.4368567, "lng": 5.4791198, "radius": 50 },
    "puzzle": {
      "title": "Twin Spires",
      "description": "Stand in front of the church and count its towers.",
      "storyContext": "The witness said the signal came from between the towers.",
      "type": "physical",
      "difficulty": "easy",
      "status": "active",
      "hints": [{ "level": 1, "text": "Look up at the front of the church.", "penaltyScore": 10 }],
      "expectedSolution": { "answer": "2" },
      "validation": { "type": "exact" },
      "scoring": { "baseScore": 100 }
    },
    "quest": {
      "title": "Signal Between the Towers",
      "description": "Find where the mysterious signal was seen at the Catharinakerk."
    }
  },
  {
    "site": { "title": "Stratumseind", "lat": 51.4364710, "lng": 5.4815348, "radius": 80 },
    "puzzle": {
      "title": "The Bartender's Sequence",
      "description": "Each bar door shows a number: 2, 3, 5, 7, 11. Which number comes next?",
      "storyContext": "A suspect left a trail of numbers along the busiest street in town.",
      "type": "sequence",
      "difficulty": "medium",
      "status": "active",
      "hints": [{ "level": 1, "text": "Each number is only divisible by 1 and itself.", "penaltyScore": 15 }],
      "expectedSolution": { "answer": "13" },
      "validation": { "type": "exact" },
      "scoring": { "baseScore": 150 }
    },
    "quest": {
      "title": "Night on Stratumseind",
      "description": "Follow the number trail along Stratumseind."
    }
  },
  {
    "site": { "title": "Eindhoven Centraal", "lat": 51.4429623, "lng": 5.4795265, "radius": 70 },
    "puzzle": {
      "title": "The Midnight Train",
      "description": "The ticket says: platform = sum of the digits of 2026. Which platform?",
      "storyContext": "An informant will only meet on the right platform.",
      "type": "code",
      "difficulty": "easy",
      "status": "active",
      "hints": [{ "level": 1, "text": "2 + 0 + 2 + 6", "penaltyScore": 10 }],
      "expectedSolution": { "answer": "10" },
      "validation": { "type": "exact" },
      "scoring": { "baseScore": 100 }
    },
    "quest": {
      "title": "The Informant at Centraal",
      "description": "Work out which platform the informant is waiting on."
    }
  },
  {
    "site": { "title": "Van Abbemuseum", "lat": 51.4344642, "lng": 5.4818311, "radius": 50 },
    "puzzle": {
      "title": "The Scrambled Label",
      "description": "A stolen exhibit label reads SUEMUM. Unscramble it.",
      "storyContext": "Someone swapped the labels in the gallery to cover their tracks.",
      "type": "riddle",
      "difficulty": "medium",
      "status": "active",
      "hints": [{ "level": 1, "text": "It is the kind of building you are standing next to.", "penaltyScore": 15 }],
      "expectedSolution": { "answer": "museum" },
      "validation": { "type": "exact" },
      "scoring": { "baseScore": 150 }
    },
    "quest": {
      "title": "The Gallery Swap",
      "description": "Restore the scrambled label at the Van Abbemuseum."
    }
  },
  {
    "site": { "title": "Witte Dame", "lat": 51.4397213, "lng": 5.4747595, "radius": 50 },
    "puzzle": {
      "title": "The White Lady's Secret",
      "description": "This building was once a Philips factory. What did it produce? One word.",
      "storyContext": "The final clue points to the building that once lit up the city.",
      "type": "logic",
      "difficulty": "hard",
      "status": "active",
      "hints": [
        { "level": 1, "text": "Think of what lights up a room.", "penaltyScore": 20 },
        { "level": 2, "text": "Philips made light bulbs, also called ...", "penaltyScore": 30 }
      ],
      "expectedSolution": { "answer": "lamp" },
      "validation": { "type": "contains" },
      "scoring": { "baseScore": 200 }
    },
    "quest": {
      "title": "The City of Light",
      "description": "Solve the final mystery at the Witte Dame."
    }
  }
]
JSON
)

COUNT=$(jq length <<<"$SEED")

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

# seed <index> <field>  -> compact JSON of SEED[index].field
seed() { jq -c ".[$1].$2" <<<"$SEED"; }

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

PUZZLE_IDS=()
SITE_IDS=()

# ---------------------------------------------------------------------------
# 1. Puzzles
# ---------------------------------------------------------------------------

echo "Creating $COUNT puzzles ..."
for ((i = 0; i < COUNT; i++)); do
  PUZZLE_IDS[i]=$(post "$PUZZLE_URL" "$(seed "$i" puzzle)")
  echo "  $(jq -r ".[$i].puzzle.title" <<<"$SEED"): ${PUZZLE_IDS[i]}"
done

# ---------------------------------------------------------------------------
# 2. Investigation sites (landmarks inside the Ring, radius in meters)
# ---------------------------------------------------------------------------

echo "Creating $COUNT investigation sites inside the Eindhoven Ring ..."
for ((i = 0; i < COUNT; i++)); do
  SITE_IDS[i]=$(post "$SITE_URL" "$(seed "$i" site)")
  echo "  $(jq -r ".[$i].site.title" <<<"$SEED"): ${SITE_IDS[i]}"
done

# ---------------------------------------------------------------------------
# 3. Quests (each links a puzzle to a site)
# ---------------------------------------------------------------------------

echo "Creating $COUNT quests ..."
for ((i = 0; i < COUNT; i++)); do
  body=$(jq -c --arg p "${PUZZLE_IDS[i]}" --arg s "${SITE_IDS[i]}" \
    '. + {puzzle: $p, investigationSite: $s}' <<<"$(seed "$i" quest)")
  id=$(post "$QUEST_URL" "$body")
  echo "  $(jq -r ".[$i].quest.title" <<<"$SEED"): $id"
done

# ---------------------------------------------------------------------------
# 4. Verify
# ---------------------------------------------------------------------------

echo "Quests now on the server:"
curl -s -m 40 "$QUEST_URL" \
  | jq '.[] | {title, site: .investigationSite.title, lat: .investigationSite.lat, lng: .investigationSite.lng}'

echo "Done."
