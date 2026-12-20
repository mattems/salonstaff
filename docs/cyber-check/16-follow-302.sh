#!/usr/bin/env bash
# 16-follow-302.sh
# Follow the 302 redirects on main-domain paths to find the real app location.

for p in app login signin sign-in signup register dashboard portal account my jobs salons apply auth; do
  loc=$(curl -sI "https://salonstaff.com.au/$p" | grep -i '^location:' | tr -d '\r')
  echo "/$p -> $loc"
done