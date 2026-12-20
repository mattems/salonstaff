for p in request code verify otp email sms send check confirm email/request email/verify sms/request sms/verify otp/request otp/verify code/request code/verify google apple oauth callback session token signin login; do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" -d '{}' "https://api.salonstaff.com.au/v1/auth/$p")
  echo "POST /v1/auth/$p -> $code"
done