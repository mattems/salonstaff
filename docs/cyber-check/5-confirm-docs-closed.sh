for p in docs api/docs v1/openapi.json api/v1/openapi.json; do
  echo -n "/$p -> "; curl -s -o /dev/null -w "%{http_code}\n" "https://api.salonstaff.com.au/$p"
done