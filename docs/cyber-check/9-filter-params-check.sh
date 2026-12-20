# Do these work? (200 with filtered results = filter exists)
for q in "featured=true" "closed=true" "verified=true" "listed=true" "state=VIC" "role=senior_stylist" "employmentType=full_time" "q=test" "search=test"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://api.salonstaff.com.au/v1/jobs?$q")
  echo "?$q -> $code"
done