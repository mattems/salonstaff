# 1. What is /docs? HTML page or JSON spec?
curl -s https://api.salonstaff.com.au/docs | head -50
echo "=== /api/docs ==="
curl -s https://api.salonstaff.com.au/api/docs | head -50

# 2. Try to grab the raw OpenAPI spec (the docs page usually loads one of these)
for p in docs/openapi.json docs/openapi.yaml docs/swagger.json api/docs/openapi.json api/docs/swagger.json openapi.json; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://api.salonstaff.com.au/$p")
  echo "/$p -> $code"
done

# 3. What does /api/v1 return? (may list routes or give a hint)
curl -s https://api.salonstaff.com.au/api/v1 | head -50
echo "=== /v1 ==="
curl -s https://api.salonstaff.com.au/v1 | head -50