#!/usr/bin/env bash
# 12-probe-auth-subroutes.sh
# Probe /v1/auth/* sub-routes with POST to find the OTP/OAuth endpoints.
# Only prints non-404 responses (hits).

for p in magic-link magiclink link sign-in sign-in/email sign-in/sms sign-in/google sign-in/apple \
         signin/email signin/sms signout sign-out whoami session sessions me token tokens refresh \
         verify-otp request-otp send-otp send-code request-code verify-code email-code sms-code \
         email-otp sms-otp otp-email otp-sms passwordless email/send sms/send email/start sms/start \
         email/confirm sms/confirm; do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" -d '{}' "https://api.salonstaff.com.au/v1/auth/$p")
  [ "$code" != "404" ] && echo "POST /v1/auth/$p -> $code"
done
echo "--- done ---"