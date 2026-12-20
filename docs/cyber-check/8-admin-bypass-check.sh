for p in .well-known/cloudflare-access-protected-resource api health robots.txt; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://admin.salonstaff.com.au/$p")
  echo "admin/$p -> $code"
done