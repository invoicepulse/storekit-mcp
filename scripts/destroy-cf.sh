#!/usr/bin/env bash
#
# Tear down an instance created by scripts/provision-cf.sh: delete both Workers,
# the optional Vectorize index, both R2 buckets, D1, session KV, and the local
# first-run setup credential. Every deletion is confirmed absent before success.
#
#   Usage: scripts/destroy-cf.sh <slug>
#
# ⚠ IRREVERSIBLE — permanently deletes that instance's data (orders, products,
# images). The slug confirmation below authorizes every secondary deletion prompt.
set -euo pipefail

SLUG="${1:-}"
if [[ ! "$SLUG" =~ ^[a-z][a-z0-9-]{1,40}$ ]]; then
  echo "usage: scripts/destroy-cf.sh <slug>   (lowercase a-z, 0-9, '-')" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
W=(npx --yes wrangler)
DB_NAME="${SLUG}-db"
BUCKET="${SLUG}-images"
FILES_BUCKET="${SLUG}-files"
INDEX="${SLUG}-products"
KV_TITLE="${SLUG}-session"
META=".instances/${SLUG}.env"
SETUP_TOKEN_FILE=".instances/${SLUG}.setup-token"
if [[ -f "$META" ]]; then
  recorded_files_bucket="$(sed -n 's/^FILES_BUCKET=//p' "$META" | head -1)"
  if [[ "$recorded_files_bucket" =~ ^[a-z][a-z0-9-]{1,63}$ ]]; then
    FILES_BUCKET="$recorded_files_bucket"
  fi
fi

echo "About to DELETE instance '$SLUG':"
echo "  • Worker          $SLUG"
echo "  • MCP Worker      ${SLUG}-mcp"
echo "  • Vectorize index $INDEX"
echo "  • R2 bucket       $BUCKET   (must be empty)"
echo "  • Private files   $FILES_BUCKET   (must be empty)"
echo "  • D1 database     $DB_NAME"
echo "  • KV namespace    $KV_TITLE"
read -rp "This is IRREVERSIBLE. Type the slug to confirm: " confirm
[[ "$confirm" == "$SLUG" ]] || { echo "aborted."; exit 0; }

# Wrangler otherwise lets a declined secondary prompt return status 0. The explicit
# slug confirmation above is the only human prompt; every later deletion is noninteractive.
export CI=1

worker_state() {
  local name="$1" output
  if output="$("${W[@]}" deployments list --name "$name" 2>&1)"; then
    printf 'present'
  elif [[ "$output" == *"code: 10007"* || "$output" == *"This Worker does not exist"* ]]; then
    printf 'absent'
  else
    printf '%s\n' "$output" >&2
    return 1
  fi
}

d1_state() {
  "${W[@]}" d1 list --json 2>/dev/null | node -e '
    let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{
      const a=JSON.parse(d);process.stdout.write(a.some(x=>x.name===process.argv[1])?"present":"absent")
    }catch(e){process.exitCode=1}})
  ' "$1"
}

r2_state() {
  local output
  if ! output="$("${W[@]}" r2 bucket list 2>&1)"; then
    printf '%s\n' "$output" >&2
    return 1
  fi
  printf '%s' "$output" | node -e '
    let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{
      const name=process.argv[1], escaped=name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
      process.stdout.write(new RegExp(`(^|[^a-z0-9-])${escaped}([^a-z0-9-]|$)`).test(d)?"present":"absent")
    })
  ' "$1"
}

vectorize_state() {
  "${W[@]}" vectorize list --json 2>/dev/null | node -e '
    let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{
      const parsed=JSON.parse(d), a=Array.isArray(parsed)?parsed:(parsed.indexes??[]);
      process.stdout.write(a.some(x=>x.name===process.argv[1])?"present":"absent")
    }catch(e){process.exitCode=1}})
  ' "$1"
}

kv_state() {
  "${W[@]}" kv namespace list 2>/dev/null | node -e '
    let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{
      const m=d.match(/\[[\s\S]*\]/), a=m?JSON.parse(m[0]):[];
      const found=a.find(x=>x.title===process.argv[1]);
      process.stdout.write(found?.id?`present:${found.id}`:"absent")
    }catch(e){process.exitCode=1}})
  ' "$1"
}

# remove_resource <state-kind> <exact-name> <delete command...>
# A present:<id> state appends that id to the delete command (used only for KV).
remove_resource() {
  local kind="$1" name="$2" state id=""
  shift 2
  if ! state="$("${kind}_state" "$name")"; then
    echo "  Could not determine whether $name exists; keeping recovery metadata." >&2
    return 1
  fi
  if [[ "$state" == present:* ]]; then
    id="${state#present:}"
    state="present"
  fi
  if [[ "$state" == "present" ]]; then
    echo "▸ Deleting $name…"
    if ! "$@" ${id:+"$id"}; then
      echo "  Deletion of $name failed; keeping recovery metadata." >&2
      return 1
    fi
  else
    echo "  ($name is already absent)"
  fi
  # The API can be briefly eventually-consistent. Never remove recovery metadata
  # until a fresh list confirms the exact resource is gone.
  for _ in 1 2 3 4 5; do
    if ! state="$("${kind}_state" "$name")"; then
      echo "  Could not verify deletion of $name; keeping recovery metadata." >&2
      return 1
    fi
    [[ "$state" == "absent" ]] && return 0
    sleep 1
  done
  echo "  $name is still present after deletion; keeping recovery metadata." >&2
  return 1
}

storefront_deleted=1
remove_resource worker "$SLUG" "${W[@]}" delete --name "$SLUG" || storefront_deleted=0
mcp_deleted=1
remove_resource worker "${SLUG}-mcp" "${W[@]}" delete --name "${SLUG}-mcp" || mcp_deleted=0
vectorize_deleted=1
remove_resource vectorize "$INDEX" "${W[@]}" vectorize delete "$INDEX" || vectorize_deleted=0
images_bucket_deleted=1
remove_resource r2 "$BUCKET" "${W[@]}" r2 bucket delete "$BUCKET" || images_bucket_deleted=0
files_bucket_deleted=1
remove_resource r2 "$FILES_BUCKET" "${W[@]}" r2 bucket delete "$FILES_BUCKET" || files_bucket_deleted=0
db_deleted=1
remove_resource d1 "$DB_NAME" "${W[@]}" d1 delete "$DB_NAME" || db_deleted=0
kv_deleted=1
remove_resource kv "$KV_TITLE" "${W[@]}" kv namespace delete --namespace-id || kv_deleted=0

if [[ "$storefront_deleted" == "1" && "$mcp_deleted" == "1" && "$vectorize_deleted" == "1" && "$db_deleted" == "1" && "$kv_deleted" == "1" && "$images_bucket_deleted" == "1" && "$files_bucket_deleted" == "1" ]]; then
  rm -f "$META" "$SETUP_TOKEN_FILE"
else
  mkdir -p .instances
  chmod 700 .instances
  {
    [[ "$storefront_deleted" == "1" ]] || echo "RESIDUAL_STOREFRONT_WORKER=$SLUG"
    [[ "$mcp_deleted" == "1" ]] || echo "RESIDUAL_MCP_WORKER=${SLUG}-mcp"
    [[ "$vectorize_deleted" == "1" ]] || echo "RESIDUAL_VECTORIZE=$INDEX"
    [[ "$db_deleted" == "1" ]] || echo "RESIDUAL_D1=$DB_NAME"
    [[ "$kv_deleted" == "1" ]] || echo "RESIDUAL_KV=$KV_TITLE"
    [[ "$images_bucket_deleted" == "1" ]] || echo "RESIDUAL_IMAGE_BUCKET=$BUCKET"
    [[ "$files_bucket_deleted" == "1" ]] || echo "RESIDUAL_FILES_BUCKET=$FILES_BUCKET"
    [[ "$images_bucket_deleted" == "1" ]] || echo "IMAGE_CLEANUP_COMMAND=npx wrangler r2 bucket delete $BUCKET"
    [[ "$files_bucket_deleted" == "1" ]] || echo "FILES_CLEANUP_COMMAND=npx wrangler r2 bucket delete $FILES_BUCKET"
  } >> "$META"
  echo "✗ Teardown of '$SLUG' is incomplete; residual metadata and the setup credential remain in .instances/." >&2
  exit 1
fi
echo "✓ Teardown of '$SLUG' verified every resource absent, including the MCP Worker."
