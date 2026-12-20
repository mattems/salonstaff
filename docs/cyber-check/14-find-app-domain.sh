#!/usr/bin/env bash
# 14-find-app-domain.sh
# Find the app/login domain by probing subdomains and grepping the main site.

echo "=== subdomain probe ==="
for sub in app portal dashboard my account login auth signin sign-in www apply jobs salon salons; do
  ip=$(dig +short $sub.salonstaff.com.au | head -1)
  [ -n "$ip" ] && echo "$sub.salonstaff.com.au -> $ip"
done

echo "=== privacy/terms links ==="
curl -s https://salonstaff.com.au/privacy | grep -oE 'https?://[a-zA-Z0-9.-]+salonstaff[a-zA-Z0-9./-]*' | sort -u
curl -s https://salonstaff.com.au/terms   | grep -oE 'https?://[a-zA-Z0-9.-]+salonstaff[a-zA-Z0-9./-]*' | sort -u

echo "=== main site links (href/src) ==="
curl -s https://salonstaff.com.au | grep -oiE '(href|src)="[^"]*"' | sort -u

echo "=== main site JS bundles ==="
curl -s https://salonstaff.com.au | grep -oiE '<script[^>]*src="[^"]*"' | sort -u