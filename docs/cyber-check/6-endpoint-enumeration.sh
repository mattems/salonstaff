for p in auth auth/login auth/register auth/refresh auth/logout auth/me \
         login register refresh logout \
         me users users/me profile \
         jobs staff salons employers candidates \
         admin admin/users admin/jobs admin/staff \
         health healthz status version; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://api.salonstaff.com.au/v1/$p")
  echo "/v1/$p -> $code"
done