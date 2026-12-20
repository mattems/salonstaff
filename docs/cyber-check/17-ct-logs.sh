#!/usr/bin/env bash
# 17-ct-logs.sh
# Query Certificate Transparency logs (crt.sh) for all subdomains of salonstaff.com.au.

echo "=== crt.sh subdomains ==="
curl -s "https://crt.sh/?q=%25.salonstaff.com.au&output=json" \
  | jq -r '.[].name_value' 2>/dev/null \
  | tr '\n' '\n' \
  | sed 's/\*\.//g' \
  | sort -u

echo "=== done ==="