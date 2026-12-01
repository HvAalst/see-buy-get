#!/usr/bin/env bash
#
# THE ROAD ENGINE ON A SERVER OF ITS OWN (2026-12-01 — the owner: "if platform down doesn't matter what is the better
# option for now and future"; then "prepare it"). The platform's server keeps its memory for the records; the engine
# gets a server sized for its map, and a region can later have its own.
#
# Makes a new DigitalOcean Droplet (Ubuntu) into that server. Run ONCE, as root, on the new Droplet — it must be in
# the SAME region and VPC network as the platform's:
#
#   curl -fsSL https://raw.githubusercontent.com/HvAalst/see-buy-get/main/04_platform/scripts/setup-roads-droplet.sh | bash
#
# It installs Docker, starts OSRM with the map the GitHub workflow "Road maps" makes every Sunday (the image `roads`,
# which anybody may fetch: it holds OpenStreetMap's roads and nothing of ours), and fetches the new map every week.
# It is safe to run again. It puts no secret on this server and needs none.
#
# WHO CAN REACH IT. The engine has no password. It listens ONLY on this Droplet's private address — the VPC network,
# which only Droplets of the same account in the same network are on — never on its public one. That is why a
# Droplet with no private address is refused here rather than started open to the internet.

set -euo pipefail

die() { printf '\n%s\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "run this as root"

IMAGE="${ROADS_IMAGE:-ghcr.io/hvaalst/see-buy-get/roads:current}"
MEMORY="${ROADS_MEMORY:-3g}"
HOME_DIR=/opt/seebuyget-roads

PRIVATE="$(curl -fsS --max-time 3 http://169.254.169.254/metadata/v1/interfaces/private/0/ipv4/address 2>/dev/null || true)"
[[ "$PRIVATE" =~ ^10\.|^172\.(1[6-9]|2[0-9]|3[01])\.|^192\.168\. ]] ||
  die "this Droplet has no private (VPC) address, so the engine would have to listen on the internet, and it has no password. Make the Droplet in the same region and VPC network as the platform's, and run this there."

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl ufw >/dev/null

# Docker, from Docker's own repository (the one in Ubuntu's is older and has no compose plugin).
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null
docker compose version >/dev/null || die "Docker is installed without its compose plugin"

# SSH and nothing else from outside. (Docker publishes ports past ufw — which is why the engine's port is bound to
# the private address below, and not left to this firewall.)
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null

install -d -m 755 "$HOME_DIR"
cat > "$HOME_DIR/docker-compose.yml" <<EOF
# Written by setup-roads-droplet.sh. The road engine, reached only on this Droplet's private address.
services:
  osrm:
    image: $IMAGE
    restart: unless-stopped
    mem_limit: $MEMORY
    stop_grace_period: 5s
    ports:
      - "$PRIVATE:5000:5000"
EOF

# The map is made on Sunday at 01:30 UTC and takes about half an hour: fetched here at 05:00, the engine restarted
# only if the map is new, and the old map's image cleared away.
cat > /etc/cron.d/seebuyget-roads <<EOF
# Written by setup-roads-droplet.sh: the week's new road map.
0 5 * * 0 root cd $HOME_DIR && docker compose pull --quiet && docker compose up -d --quiet-pull && docker image prune -f >/dev/null 2>&1
EOF
chmod 644 /etc/cron.d/seebuyget-roads

cd "$HOME_DIR"
docker compose pull --quiet
docker compose up -d

# It reads the whole map into memory before it answers: a minute or two. Asked about two places in Amsterdam, then
# two in Nairobi — either answering means it runs.
printf 'Waiting for the engine to read its map'
ANSWERED=""
for _ in $(seq 1 60); do
  for pair in "4.8952,52.3702;4.9041,52.3676" "36.8219,-1.2921;36.8172,-1.2833"; do
    if curl -fsS --max-time 4 "http://$PRIVATE:5000/table/v1/driving/$pair?annotations=distance" 2>/dev/null | grep -q '"code":"Ok"'; then
      ANSWERED=yes
    fi
  done
  [[ -n "$ANSWERED" ]] && break
  printf '.'
  sleep 5
done
printf '\n'

if [[ -z "$ANSWERED" ]]; then
  docker compose ps
  docker compose logs --tail 20 osrm || true
  die "The engine did not answer within five minutes. If the lines above say it was killed or keeps restarting, this Droplet has too little memory for the map (it needs about 3 GB for Kenya and the Netherlands): resize it and run this again."
fi

cat <<EOF

The road engine is running, on $PRIVATE only.

On the PLATFORM's server, in /opt/seebuyget/.env:

  1. take out (or put a # before) the line   COMPOSE_PROFILES=roads
  2. set                                     GLOS_ROUTER_URL=http://$PRIVATE:5000

Then on GitHub: Actions → Deploy → Run workflow, the field left empty.
The console's Connections screen then says whether it answers ("Check now").

EOF
