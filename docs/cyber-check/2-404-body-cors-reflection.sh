# 404 body — may leak framework/version
curl -s https://api.salonstaff.com.au/ | jq . 2>/dev/null || curl -s https://api.salonstaff.com.au/

# CORS reflection test — does it echo evil.com back?
echo "--- evil.com ---"
curl -sI -H "Origin: https://evil.com" https://api.salonstaff.com.au/ | grep -i "access-control"
echo "--- null ---"
curl -sI -H "Origin: null" https://api.salonstaff.com.au/ | grep -i "access-control"
echo "--- salonstaff (legit) ---"
curl -sI -H "Origin: https://salonstaff.com.au" https://api.salonstaff.com.au/ | grep -i "access-control"