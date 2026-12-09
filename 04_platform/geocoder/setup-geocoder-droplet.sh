#!/usr/bin/env bash
#
# OUR OWN ADDRESS SEARCH ON A SERVER OF ITS OWN (the owner, 2026-12-09: "run our own (G1)"). The platform finds a typed address
# by asking a Nominatim-compatible service (GLOS_GEOCODER_URL); until this runs, that is OpenStreetMap's own, which allows
# light use only (one ask a second). This makes a new DigitalOcean Droplet into our own, reached on the private network only.
#
# Run as root on the new Droplet — 8 GB of memory, in the SAME region and VPC network as the platform's (DEPLOY.md, "Our own
# address search") — in its Console:
#
#   curl -fsSL https://raw.githubusercontent.com/HvAalst/see-buy-get/main/04_platform/geocoder/setup-geocoder-droplet.sh | bash
#
# It installs Docker and the tools, puts the files in /opt/seebuyget-geocoder, makes the server's own settings there, sets the
# refresh for the first Sunday of every month, and starts the first import IN THE BACKGROUND: it takes hours, and goes on
# when the Console is closed. `seebuyget-geocoder status` then says how far it is, and prints the line for the platform's .env
# once the search answers. Safe to run again: what is set stays set, and an import running or answering is left alone.
#
# WHICH COUNTRIES: those that take sign-ups on the site (its public list of countries), read again every morning — a country
# switched on in the console starts a refresh by itself. To name them instead, put them before `bash`: ... | COUNTRIES="NL KE" bash
#
# NO SECRET is in this script or in git. The database's own password is made here, on this server, and stays in its .env.
# WHO CAN REACH IT: the search has no password, so it listens on this Droplet's private (VPC) address only — never its public
# one. A Droplet with no private address is refused rather than started open to the internet.

set -euo pipefail

die() { printf '\nSTOPPED: %s\n\n' "$*" >&2; exit 1; }
step() { printf '\n== Step %s\n' "$*"; }

[[ $EUID -eq 0 ]] || die "run this as root (the Droplet's Console signs you in as root)."

SOURCE="${GEOCODER_SOURCE:-https://raw.githubusercontent.com/HvAalst/see-buy-get/main/04_platform/geocoder}"
HOME_DIR=/opt/seebuyget-geocoder
UNIT=seebuyget-geocoder-refresh

# --- 1 ---------------------------------------------------------------------------------------------------------------
step "1 of 7: this Droplet's private address"
PRIVATE="$(curl -fsS --max-time 3 http://169.254.169.254/metadata/v1/interfaces/private/0/ipv4/address 2>/dev/null || true)"
[[ "$PRIVATE" =~ ^10\.|^172\.(1[6-9]|2[0-9]|3[01])\.|^192\.168\. ]] ||
  die "this Droplet has no private (VPC) address, so the search would have to listen on the internet, and it has no password. Make the Droplet in the same region and VPC network as the platform's, and run this there."
echo "   $PRIVATE"

# --- 2 ---------------------------------------------------------------------------------------------------------------
step "2 of 7: memory and disk"
MEM_MB="$(awk '/^MemTotal:/ {print int($2 / 1024)}' /proc/meminfo)"
DISK_GB="$(df --output=avail -BG / | tail -n 1 | tr -dc '0-9')"
echo "   ${MEM_MB} MB of memory, ${DISK_GB} GB of disk free"
# A refresh imports beside the database that answers, so for a while two run at once: 8 GB is the least that holds both.
(( MEM_MB >= 7400 )) || die "this Droplet has ${MEM_MB} MB of memory. A monthly refresh runs a new import beside the search that answers, so that the search never goes dark, and both need 8 GB. Resize it (Resize → 8 GB / 4 CPUs), then run this again."
(( DISK_GB >= 60 )) || die "this Droplet has ${DISK_GB} GB of disk free; the import needs about 60 GB. Make it with a larger disk, then run this again."
# The import's ceiling: about three fifths of the memory, the rest for the database answering beside it and the system.
SLOT_MEMORY="$(( MEM_MB * 62 / 100 ))m"
# One CPU left for the database answering while the other imports.
THREADS="$(( $(nproc) > 1 ? $(nproc) - 1 : 1 ))"

# --- 3 ---------------------------------------------------------------------------------------------------------------
step "3 of 7: the tools (Docker, osmium, jq)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl jq osmium-tool openssl ufw >/dev/null
# Docker, from Docker's own repository (Ubuntu's is older and has no compose plugin).
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null
docker compose version >/dev/null || die "Docker is installed without its compose plugin"
echo "   $(docker --version)"

# --- 4 ---------------------------------------------------------------------------------------------------------------
step "4 of 7: the firewall on this Droplet"
# SSH and nothing else from outside. (Docker publishes ports past ufw — which is why the search's port is bound to the private
# address in docker-compose.yml, and not left to this firewall. DigitalOcean's own firewall is the second guard: DEPLOY.md.)
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null
echo "   SSH only, from outside"

# --- 5 ---------------------------------------------------------------------------------------------------------------
step "5 of 7: the files, and this server's own settings"
install -d -m 755 "$HOME_DIR" "$HOME_DIR/data" "$HOME_DIR/door"
# From the folder this script is in, where it was run from a copy of the repository; otherwise from GitHub, beside it.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]:-/nonexistent}")" 2>/dev/null && pwd || true)"
fetch() {
  if [[ -n "$HERE" && -f "$HERE/$1" && "$HERE" != "$HOME_DIR" ]]; then
    cp "$HERE/$1" "$HOME_DIR/$1.new"
  else
    curl -fsSL --retry 3 -o "$HOME_DIR/$1.new" "$SOURCE/$1" || die "could not fetch $SOURCE/$1"
  fi
  mv -f "$HOME_DIR/$1.new" "$HOME_DIR/$1"
}
fetch docker-compose.yml
fetch refresh.sh
chmod 755 "$HOME_DIR/refresh.sh"
ln -sf "$HOME_DIR/refresh.sh" /usr/local/bin/seebuyget-geocoder

ENV="$HOME_DIR/.env"
touch "$ENV"
chmod 600 "$ENV"
# Set where absent or empty; a value that is there is left as it is.
keep() { grep -qE "^$1=.+" "$ENV" || { sed -i "/^$1=/d" "$ENV"; printf '%s=%s\n' "$1" "$2" >> "$ENV"; }; }
# Set every time: what this Droplet is (a resize changes the last two).
always() { sed -i "/^$1=/d" "$ENV"; printf '%s=%s\n' "$1" "$2" >> "$ENV"; }
if ! grep -q '^# Written by setup-geocoder-droplet.sh' "$ENV"; then
  { echo "# Written by setup-geocoder-droplet.sh: this server's own settings. Never in git. DEPLOY.md, \"Our own address search\"."; cat "$ENV"; } > "$ENV.new"
  chmod 600 "$ENV.new"
  mv -f "$ENV.new" "$ENV"
fi
always PRIVATE_ADDRESS "$PRIVATE"
always SLOT_MEMORY "$SLOT_MEMORY"
always THREADS "$THREADS"
keep NOMINATIM_PASSWORD "$(openssl rand -hex 24)"
keep IMPORT_STYLE full
keep SITE "${SBG_SITE:-https://seebuyget.com}"
if [[ -n "${COUNTRIES:-}" ]]; then always COUNTRIES "$COUNTRIES"; else grep -q '^COUNTRIES=' "$ENV" || echo 'COUNTRIES=' >> "$ENV"; fi
echo "   $HOME_DIR (settings in $ENV, readable by root only)"

# --- 6 ---------------------------------------------------------------------------------------------------------------
step "6 of 7: the refresh on the first Sunday of every month"
cat > "/etc/systemd/system/$UNIT.service" <<EOF
# Written by setup-geocoder-droplet.sh: the countries imported afresh beside the search that answers, then switched over.
[Unit]
Description=SeeBuyGet address search: a fresh import of the countries, switched over when it answers
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$HOME_DIR/refresh.sh refresh
TimeoutStartSec=infinity
Nice=10
EOF
cat > "/etc/systemd/system/$UNIT.timer" <<EOF
# Written by setup-geocoder-droplet.sh. Geofabrik makes its files every day; once a month is plenty for addresses.
[Unit]
Description=SeeBuyGet address search: the monthly refresh

[Timer]
OnCalendar=Sun *-*-01..07 02:00:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF
# Every morning: a country switched on in the console since the last import starts a refresh at once.
cat > /etc/systemd/system/seebuyget-geocoder-countries.service <<EOF
# Written by setup-geocoder-droplet.sh: a country switched on since the last import? Then a refresh now.
[Unit]
Description=SeeBuyGet address search: a refresh when a country has been switched on
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$HOME_DIR/refresh.sh check-countries
EOF
cat > /etc/systemd/system/seebuyget-geocoder-countries.timer <<EOF
# Written by setup-geocoder-droplet.sh.
[Unit]
Description=SeeBuyGet address search: the daily look at the countries

[Timer]
OnCalendar=*-*-* 03:30:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now "$UNIT.timer" seebuyget-geocoder-countries.timer >/dev/null
echo "   next: $(systemctl show -p NextElapseUSecRealtime --value "$UNIT.timer"); and every morning, a country switched on since the last import starts one at once"

# --- 7 ---------------------------------------------------------------------------------------------------------------
step "7 of 7: the first import"
cd "$HOME_DIR"
echo "   Fetching the programs (Nominatim and the door) ..."
docker compose pull --quiet door blue
echo "   The countries: $(seebuyget-geocoder countries || echo '(could not be read just now: the import reads them again)')"
if [[ -s live ]]; then
  echo "   The search is already set up here: nothing is imported now. The next refresh is on the date above."
elif systemctl is-active --quiet "$UNIT.service"; then
  echo "   The first import is already running."
else
  systemctl start --no-block "$UNIT.service"
  echo "   The first import has started, in the background."
fi

cat <<EOF

Set up. The first import takes some hours; closing this window does not stop it. To see how far it is, open this
Droplet's Console again later and type:

    seebuyget-geocoder status

When it answers, that prints the one line to put in the platform's /opt/seebuyget/.env:

    GLOS_GEOCODER_URL=http://$PRIVATE:8080

EOF
