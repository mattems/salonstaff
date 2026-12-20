# Look for API reference / docs
for p in docs reference api-reference api/docs api/reference openapi openapi.json openapi.yaml swagger swagger.json swagger-ui swagger/index.html .well-known/openapi.json; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://api.salonstaff.com.au/$p")
  [ "$code" != "404" ] && echo "/$p -> $code"
done

# Common API prefixes — see what responds
for p in api api/v1 api/v2 v1 v2 auth login users me admin jobs staff; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://api.salonstaff.com.au/$p")
  echo "/$p -> $code"
done