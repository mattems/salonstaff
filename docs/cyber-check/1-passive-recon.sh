# --- DNS / infra ---
dig salonstaff.com.au +short
dig admin.salonstaff.com.au +short
dig api.salonstaff.com.au +short

# --- Headers on all three hosts ---
echo "=== MAIN ==="; curl -sI https://salonstaff.com.au
echo "=== ADMIN ==="; curl -sI https://admin.salonstaff.com.au
echo "=== API ==="; curl -sI https://api.salonstaff.com.au

# --- Tech fingerprint (first 80 lines of HTML) ---
echo "=== MAIN HTML ==="; curl -s https://salonstaff.com.au | head -80
echo "=== ADMIN HTML ==="; curl -s https://admin.salonstaff.com.au | head -80