for sub in app portal dashboard my account login auth signin www; do
  ip=$(dig +short $sub.salonstaff.com.au | head -1)
  [ -n "$ip" ] && echo "$sub.salonstaff.com.au -> $ip"
done

curl -s https://salonstaff.com.au/privacy | grep -oE 'https?://[a-zA-Z0-9.-]+salonstaff[a-zA-Z0-9./-]*' | sort -u
curl -s https://salonstaff.com.au/terms   | grep -oE 'https?://[a-zA-Z0-9.-]+salonstaff[a-zA-Z0-9./-]*' | sort -u