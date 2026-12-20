#!/usr/bin/env bash
# 13-probe-auth-kebab.sh
# Probe /v1/auth/* with kebab-case naming (discovered via sign-out).
# Only prints non-404 responses.

for p in sign-in sign-up sign-out signin signup \
         sign-in/email sign-in/sms sign-in/google sign-in/apple \
         sign-up/email sign-up/sms \
         request-code request-otp send-code send-otp \
         verify-code verify-otp check-code check-otp confirm-code confirm-otp \
         email-code sms-code email-otp sms-otp \
         magic-link magiclink \
         refresh-token refresh-session rotate-token \
         session sessions me whoami user current-user \
         oauth oauth/google oauth/apple google apple callback \
         verify-email verify-phone verify-sms verify-email-code verify-sms-code \
         email/request email/verify sms/request sms/verify \
         code/request code/verify otp/request otp/verify; do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" -d '{}' "https://api.salonstaff.com.au/v1/auth/$p")
  [ "$code" != "404" ] && echo "POST /v1/auth/$p -> $code"
done
echo "--- done ---"