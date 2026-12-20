# Is there a limit cap? Can we dump the whole table?
curl -s "https://api.salonstaff.com.au/v1/jobs?limit=1000" | jq '.items | length'
curl -s "https://api.salonstaff.com.au/v1/jobs?limit=10000" | jq '.items | length'
curl -s "https://api.salonstaff.com.au/v1/jobs?pageSize=1000" | jq '.items | length'

# Check pagination metadata
curl -s https://api.salonstaff.com.au/v1/jobs | jq 'del(.items)'