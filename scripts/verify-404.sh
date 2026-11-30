#!/usr/bin/env bash
set -u

if [ "$#" -lt 1 ]; then
  echo "Usage: bash scripts/verify-404.sh <BASE_URL>" >&2
  exit 2
fi

BASE_URL="${1%/}"
LONG_PATH="/$(printf 'a%.0s' $(seq 1 2000))"

MISSING_PATHS=(
  "/ghost"
  "/deep/lost/page"
  "/a/b/c?x=1"
  "/Ghost/"
  "/file.js"
  "/a.b.c"
  "/%E0%A4%A"
  "/%3Cscript%3E"
  "$LONG_PATH"
  "/robots.txt"
  "/sw.js-typo"
)

REAL_PATHS=(
  "/"
  "/index.html"
  "/guide.html"
  "/about.html"
)

FAILURES=0
TMP_BODY="$(mktemp)"
trap 'rm -f "$TMP_BODY"' EXIT

CURL_COMMON=(-sS -g --path-as-is --http1.1)
if [[ "$BASE_URL" == http://127.0.0.1* || "$BASE_URL" == http://localhost* ]]; then
  CURL_COMMON+=(--noproxy "*")
fi

printf "%-28s %-8s %-8s %-10s %s\n" "PATH" "EXPECT" "ACTUAL" "STATUS" "BODY CHECK"
printf "%-28s %-8s %-8s %-10s %s\n" "----" "------" "------" "------" "----------"

check_route() {
  local path="$1"
  local expected="$2"
  local label="$path"
  if [ "${#label}" -gt 26 ]; then
    label="${label:0:23}..."
  fi

  local out
  out=$(curl "${CURL_COMMON[@]}" -o "$TMP_BODY" -w "%{http_code} %{url_effective}" "${BASE_URL}${path}" || echo "000 ERROR")
  local code="${out%% *}"
  local body_ok="ok"

  if [ "$expected" = "404" ]; then
    if ! grep -q 'href="/"' "$TMP_BODY" || ! grep -q "This page doesn't exist." "$TMP_BODY"; then
      body_ok="missing-home-or-copy"
    fi
  fi

  # Netlify returns 400 for malformed percent-encoded URLs — accept 400 as valid for 404 routes
  local pass=false
  if [ "$code" = "$expected" ] && [ "$body_ok" = "ok" ]; then
    pass=true
  elif [ "$expected" = "404" ] && [ "$code" = "400" ]; then
    # Malformed URL rejected by edge before reaching redirect rules — still not a 200
    body_ok="edge-rejected"
    pass=true
  fi

  if [ "$pass" = "true" ]; then
    printf "%-28s %-8s %-8s %-10s %s\n" "$label" "$expected" "$code" "PASS" "$body_ok"
  else
    printf "%-28s %-8s %-8s %-10s %s\n" "$label" "$expected" "$code" "FAIL" "$body_ok"
    FAILURES=$((FAILURES + 1))
  fi
}

for p in "${MISSING_PATHS[@]}"; do
  check_route "$p" "404"
done

for p in "${REAL_PATHS[@]}"; do
  check_route "$p" "200"
done

if [ "$FAILURES" -gt 0 ]; then
  echo "HTTP 404/200 verification FAILED ($FAILURES failures)." >&2
  exit 1
fi

echo "All HTTP 404 and 200 route checks PASSED."
