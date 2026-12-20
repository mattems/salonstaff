#!/usr/bin/env bash
# 15-find-app-paths.sh
# Find the app/login page — probe paths on main domain + inspect privacy/terms for clues.

echo "=== paths on main domain ==="
for p in app login signin sign-in signup register dashboard portal account my jobs salons apply auth; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://salonstaff.com.au/$p")
  [ "$code" != "404" ] && echo "/$p -> $code"
done

echo "=== privacy page (full body — may mention app URL) ==="
curl -s https://salonstaff.com.au/privacy | grep -oiE '(https?://[^"<> ]+|app\.[a-z0-9.-]+|login|sign.?in|portal|dashboard)' | sort -u

echo "=== terms page ==="
curl -s https://salonstaff.com.au/terms | grep -oiE '(https?://[^"<> ]+|app\.[a-z0-9.-]+|login|sign.?in|portal|dashboard)' | sort -u

echo "=== check www subdomain (may differ from apex) ==="
curl -sI https://www.salonstaff.com.au | head -20