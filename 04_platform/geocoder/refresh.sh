#!/usr/bin/env bash
#
# OUR OWN ADDRESS SEARCH — THE REFRESH, AND WHAT IT SAYS (the owner, 2026-12-09: "run our own (G1)"). Installed by
# setup-geocoder-droplet.sh as /opt/seebuyget-geocoder/refresh.sh, and as the command `seebuyget-geocoder`:
#
#   seebuyget-geocoder                 the same as `status`
#   seebuyget-geocoder status          does it answer, which countries, the line for the platform's .env, the last refresh
#   seebuyget-geocoder refresh-now     start a refresh in the background (it goes on when the window is closed)
#   seebuyget-geocoder countries       which countries the next refresh would import
#   seebuyget-geocoder refresh         the refresh itself, in this window (the monthly timer runs this)
#   seebuyget-geocoder check-countries a country switched on since the last import? then a refresh now (a daily timer)
#
# WHAT A REFRESH DOES. Nominatim's own guidance for several regions in one database: one import of all of them, made from the
# regions' files merged (mediagis howto.md: "merge the PBF files with a tool such as Osmium"); keeping such a database
# up to date needs per-region scripts the image does not carry (nominatim.org, "Advanced installations"). So every month the
# countries are imported AFRESH, beside the database that answers, and only a new import that answers in every country
# takes over:
#
#   1. the countries: those that take sign-ups on the site (its public list, `joinable`) — a country switched on in the
#      console starts a refresh the next morning (check-countries) — or, where .env has a COUNTRIES line, those;
#   2. each country's file from Geofabrik, checked against its checksum, merged into one (osmium);
#   3. imported into the database that is NOT answering (blue or green), while the other goes on answering;
#   4. checked: Nominatim says OK, and every country has streets and house numbers in it;
#   5. the door turned to it (a reload: no ask is dropped), checked again through the door;
#   6. the old database and the files deleted.
#
# Any step that fails stops the refresh there: the database that answered goes on answering, the half-made one is deleted,
# and `status` says what went wrong. Nothing here is a secret, and nothing secret is printed.

set -euo pipefail

HOME_DIR=/opt/seebuyget-geocoder
PROJECT=seebuyget-geocoder
LOCK=/run/seebuyget-geocoder.lock
UNIT=seebuyget-geocoder-refresh.service
# An import that has not finished in this long is stopped: a country the size of the Netherlands takes hours, not days.
MOST_HOURS=36
# The fewest streets and houses a country must have to count as imported (a country's admin areas alone have none).
FEWEST_PLACES=1000

say() { printf '%s  %s\n' "$(date -u '+%Y-%m-%d %H:%M UTC')" "$*"; }

[[ $EUID -eq 0 ]] || { echo "Run this as root (the Droplet's Console signs you in as root)." >&2; exit 1; }
cd "$HOME_DIR" 2>/dev/null || { echo "$HOME_DIR is missing: run setup-geocoder-droplet.sh first (DEPLOY.md, \"Our own address search\")." >&2; exit 1; }

setting() { { grep -E "^$1=" .env 2>/dev/null || true; } | tail -n 1 | cut -d= -f2-; }
PRIVATE="$(setting PRIVATE_ADDRESS)"
SITE="$(setting SITE)"; SITE="${SITE:-https://seebuyget.com}"; SITE="${SITE%/}"
STYLE="$(setting IMPORT_STYLE)"; STYLE="${STYLE:-full}"
URL="http://$PRIVATE:8080"

live_slot() { local s; s="$(cat live 2>/dev/null || true)"; [[ "$s" == blue || "$s" == green ]] && echo "$s" || true; }
other_slot() { [[ "$1" == blue ]] && echo green || echo blue; }

# --- What the last refresh came to, for `status` ----------------------------------------------------------------------
record() { # result, countries, why
  printf 'when=%s\nresult=%s\ncountries=%s\nstyle=%s\nwhy=%s\n' "$(date -u '+%Y-%m-%d %H:%M UTC')" "$1" "$2" "$STYLE" "$3" > last-refresh.new
  mv -f last-refresh.new last-refresh
}

# --- Which countries -------------------------------------------------------------------------------------------------
# Prints "CODE<TAB>Name" per country. A COUNTRIES line in .env (codes, spaces or commas between) wins over the site's list.
countries() {
  local set list
  set="$(setting COUNTRIES | tr 'a-z,' 'A-Z ')"
  if [[ -n "${set// /}" ]]; then
    for c in $set; do
      [[ "$c" =~ ^[A-Z]{2}$ ]] || { echo "The COUNTRIES line in $HOME_DIR/.env has '$c', which is not a two-letter country code." >&2; return 1; }
      printf '%s\t\n' "$c"
    done | sort -u
    return 0
  fi
  list="$(curl -fsS --max-time 30 --retry 3 --retry-delay 10 "$SITE/v1/sbg/countries")" || {
    echo "Could not read the list of countries from $SITE/v1/sbg/countries." >&2
    return 1
  }
  jq -r '.[] | select(.joinable == true) | select(.country | test("^[A-Z]{2}$")) | "\(.country)\t\(.name // "")"' <<<"$list" | sort -u
}

# --- The door: which database answers --------------------------------------------------------------------------------
write_door() {
  install -d -m 755 door
  cat > door/Caddyfile.new <<EOF
# Written by refresh.sh: the database that answers now ($1). Turned to the other only after that one is imported and checked.
{
	admin localhost:2019
	auto_https off
}

http://:8080 {
	reverse_proxy $1:8080
}
EOF
  chmod 644 door/Caddyfile.new
  mv -f door/Caddyfile.new door/Caddyfile
}

turn_door() {
  write_door "$1"
  if [[ -n "$(docker compose ps -q --status running door 2>/dev/null)" ]]; then
    docker compose exec -T door caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
  else
    docker compose up -d door >/dev/null
  fi
}

answers_at_door() {
  local i
  for i in $(seq 1 30); do
    [[ "$(curl -fsS --max-time 5 "$URL/status" 2>/dev/null || true)" == OK ]] && return 0
    sleep 2
  done
  return 1
}

# --- The refresh -----------------------------------------------------------------------------------------------------
refresh() {
  exec 9>"$LOCK"
  flock -n 9 || { say "A refresh is already running; this one is not started. 'seebuyget-geocoder status' says how far it is."; exit 0; }

  local live target codes names named missing urls url name sum want got merged size free need cid state restarts health started n hits
  live="$(live_slot)"
  target="$(other_slot "${live:-green}")"
  local done_ok=""

  # Whatever stops the refresh before the door turned: the half-made database and its files go, the one answering stays.
  fail() {
    say "STOPPED: $1"
    if [[ -z "$done_ok" ]]; then
      docker compose rm -sf "$target" >/dev/null 2>&1 || true
      docker volume rm -f "${PROJECT}_${target}-db" >/dev/null 2>&1 || true
      rm -f "data/$target.osm.pbf" "data/$target.osm.pbf.part"
      rm -rf work
    fi
    record failed "${codes:-}" "$1"
    if [[ -n "$live" ]]; then
      say "Nothing changed for the platform: the database that answered ($live) goes on answering."
    fi
    exit 1
  }

  say "Refresh started. Answering now: ${live:-nothing yet}. Importing into: $target. Style: $STYLE."

  # 1. Which countries.
  named="$(countries)" || fail "could not tell which countries to import (the lines above say why)"
  codes="$(cut -f1 <<<"$named" | tr '\n' ' ' | sed 's/ *$//')"
  [[ -n "$codes" ]] || fail "no country takes sign-ups on $SITE yet, so there is nothing to import. Switch a country on in the console, or put a COUNTRIES line in $HOME_DIR/.env (for example COUNTRIES=NL KE), then run 'seebuyget-geocoder refresh-now'."
  say "Countries: $codes"

  # 2. Each country's file from Geofabrik, by its code in Geofabrik's own index — the smallest area that is that country.
  rm -rf work && install -d -m 755 work data
  curl -fsS --max-time 120 --retry 3 --retry-delay 10 -o work/index.json https://download.geofabrik.de/index-v1-nogeom.json ||
    fail "could not read Geofabrik's list of extracts (download.geofabrik.de); try again later with 'seebuyget-geocoder refresh-now'"
  urls=""
  missing=""
  for c in $codes; do
    url="$(jq -r --arg c "$c" '[.features[].properties | select((.["iso3166-1:alpha2"] // []) | index($c))] | sort_by(.["iso3166-1:alpha2"] | length) | .[0].urls.pbf // empty' work/index.json)"
    if [[ -z "$url" ]]; then missing="$missing $c"; continue; fi
    [[ " $urls " == *" $url "* ]] || urls="$urls $url"
  done
  [[ -z "$missing" ]] || fail "Geofabrik has no extract for:$missing. Take it out of the COUNTRIES line, or ask a developer to add its file by hand."

  for url in $urls; do
    name="$(basename "$url")"
    say "Downloading $name"
    curl -fL --silent --show-error --retry 3 --retry-delay 30 -o "work/$name.part" "$url" || fail "could not download $url"
    mv -f "work/$name.part" "work/$name"
    # Geofabrik puts a checksum beside every file: a download cut short or changed on the way is not imported.
    sum="$(curl -fsS --max-time 60 --retry 3 "$url.md5" | awk '{print $1}')" || fail "could not read the checksum of $name ($url.md5)"
    got="$(md5sum "work/$name" | awk '{print $1}')"
    [[ -n "$sum" && "$sum" == "$got" ]] || fail "$name did not arrive whole (its checksum differs); try again later"
  done

  merged="data/$target.osm.pbf"
  if [[ "$(wc -w <<<"$urls")" -eq 1 ]]; then
    mv -f "work/$(basename $urls)" "$merged.part"
  else
    say "Merging the countries into one file (osmium)"
    # shellcheck disable=SC2046
    osmium merge $(for url in $urls; do printf 'work/%s ' "$(basename "$url")"; done) -o "$merged.part" -f pbf --overwrite ||
      fail "osmium could not merge the countries' files"
  fi
  chmod 644 "$merged.part"
  mv -f "$merged.part" "$merged"
  rm -rf work

  # Room for the import beside the database answering: an import of the `address` style takes about ten times its file
  # while it runs (nominatim.org, "Importing the database": 545 GB from a planet file of about 55 GB), and keeps about half.
  size="$(stat -c %s "$merged")"
  free="$(df --output=avail -B1 /var/lib/docker | tail -n 1 | tr -d ' ')"
  need=$(( size * 12 + 3 * 1024 * 1024 * 1024 ))
  (( free > need )) || fail "too little disk for this import: $(( free / 1073741824 )) GB free, about $(( need / 1073741824 )) GB needed. Resize the Droplet to a larger disk, then run 'seebuyget-geocoder refresh-now'."
  say "The countries' file: $(( size / 1048576 )) MB. Free disk: $(( free / 1073741824 )) GB."

  # 3. Import into the database that is not answering. A fresh one: the old copy of it, if any, goes first.
  docker compose rm -sf "$target" >/dev/null 2>&1 || true
  docker volume rm -f "${PROJECT}_${target}-db" >/dev/null 2>&1 || true
  say "Import started into $target. It takes hours; the search answers from ${live:-nowhere yet} meanwhile."
  docker compose up -d "$target" >/dev/null || fail "the $target database would not start"
  cid="$(docker compose ps -aq "$target")"
  started=$(date +%s)
  while :; do
    state=gone restarts=0 health=none
    read -r state restarts health < <(docker inspect -f '{{.State.Status}} {{.RestartCount}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null) || true
    [[ "$health" == healthy ]] && break
    if [[ "$state" != running || "$restarts" -gt 0 ]]; then
      docker compose logs --no-color --tail 30 "$target" || true
      fail "the import stopped before it finished (the lines above are its last words). If they say it was killed or ran out of memory, the Droplet is too small for these countries: resize it, then 'seebuyget-geocoder refresh-now'."
    fi
    if (( $(date +%s) - started > MOST_HOURS * 3600 )); then
      docker compose logs --no-color --tail 30 "$target" || true
      fail "the import had not finished after $MOST_HOURS hours"
    fi
    if (( ($(date +%s) - started) % 1800 < 60 )); then
      say "Still importing ($(( ($(date +%s) - started) / 60 )) minutes so far): $(docker compose logs --no-color --tail 1 "$target" 2>/dev/null | cut -c1-160)"
    fi
    sleep 60
  done
  say "Import finished in $(( ($(date +%s) - started) / 60 )) minutes."

  # 4. Checked before anybody is sent to it: streets and houses in every country, and a search for each country's name.
  # (Each `exec` reads from /dev/null: it would otherwise take the rest of the country list as its own input.)
  while IFS=$'\t' read -r c name; do
    [[ -n "$c" ]] || continue
    n="$(docker compose exec -T "$target" sudo -u nominatim psql -d nominatim -tAc "SELECT count(*) FROM placex WHERE country_code = '${c,,}' AND rank_address >= 26" </dev/null 2>/dev/null | tr -d '[:space:]')" || n=""
    [[ "$n" =~ ^[0-9]+$ ]] || fail "could not count the streets and houses of $c in the new database"
    (( n >= FEWEST_PLACES )) || fail "the new database has only $n streets and houses in $c"
    if [[ -n "$name" ]]; then
      hits="$(docker compose exec -T "$target" curl -fsS --max-time 20 "http://127.0.0.1:8080/search?format=jsonv2&limit=1&countrycodes=${c,,}&q=$(jq -rn --arg s "$name" '$s|@uri')" </dev/null 2>/dev/null || true)"
      [[ "$(jq -r 'if type == "array" and length > 0 then .[0].lat else "" end' <<<"${hits:-[]}" 2>/dev/null)" != "" ]] || fail "the new database does not find '$name' in $c"
    fi
    say "$c: $n streets and houses."
  done <<<"$named"

  # 5. The door turns to it; asked through the door, as the platform asks.
  say "Turning the door to $target"
  turn_door "$target" || { [[ -n "$live" ]] && turn_door "$live" || true; fail "the door could not be turned to $target"; }
  if ! answers_at_door; then
    if [[ -n "$live" ]]; then turn_door "$live" || true; fi
    fail "the search did not answer at $URL after the door turned; it was turned back"
  fi
  echo "$target" > live.new && mv -f live.new live
  done_ok=yes

  # 6. The old database and the files: nothing needs them now.
  if [[ -n "$live" ]]; then
    docker compose rm -sf "$live" >/dev/null 2>&1 || true
    docker volume rm -f "${PROJECT}_${live}-db" >/dev/null 2>&1 || true
    rm -f "data/$live.osm.pbf"
  fi
  rm -f "$merged"
  docker image prune -f >/dev/null 2>&1 || true

  echo "$codes" > imported.new && mv -f imported.new imported
  record ok "$codes" ""
  say "Done. The search answers at $URL with: $codes."
}

# --- Every day: a country switched on since the last import starts a refresh at once ------------------------------------
# Not again for the same countries when their last refresh failed: that one waits for a person (status says why), rather
# than an import that cannot succeed running every day.
check_countries() {
  local now have missing c
  systemctl is-active --quiet "$UNIT" && { say "A refresh is running; nothing to check."; return 0; }
  now="$(countries | cut -f1 | tr '\n' ' ' | sed 's/ *$//')" || { say "Could not read the countries today; tomorrow again."; return 0; }
  [[ -n "$now" ]] || { say "No country takes sign-ups yet."; return 0; }
  have=" $(cat imported 2>/dev/null || true) "
  missing=""
  for c in $now; do [[ "$have" == *" $c "* ]] || missing="$missing $c"; done
  [[ -n "$missing" ]] || { say "Every country is imported ($now)."; return 0; }
  if [[ "$(setting_last result)" == failed && "$(setting_last countries)" == "$now" ]]; then
    say "Not imported yet:$missing — the last refresh for these countries failed ($(setting_last why)); 'seebuyget-geocoder refresh-now' tries again."
    return 0
  fi
  say "Not imported yet:$missing — a refresh starts now."
  systemctl start --no-block "$UNIT"
}

# --- What it says ----------------------------------------------------------------------------------------------------
status() {
  local live answer updated running
  live="$(live_slot)"
  echo
  echo "OUR OWN ADDRESS SEARCH"
  echo
  answer="$(curl -fsS --max-time 5 "$URL/status?format=json" 2>/dev/null || true)"
  if [[ -n "$PRIVATE" && "$(jq -r '.status // empty' <<<"$answer" 2>/dev/null)" == 0 ]]; then
    updated="$(jq -r '.data_updated // "?"' <<<"$answer")"
    echo "  It answers:       YES (map data as of $updated)"
    echo "  Countries:        $(setting_last countries)"
    echo
    echo "  The line for the platform's /opt/seebuyget/.env:"
    echo
    echo "      GLOS_GEOCODER_URL=$URL"
    echo
    echo "  Ready to paste into the PLATFORM's Droplet Console, one at a time (DEPLOY.md, \"Our own address search\"):"
    echo
    echo "    A. the check — it answers OK:"
    echo "      curl -s $URL/status"
    echo "    B. the switch:"
    echo "      sed -i '/^GLOS_GEOCODER_URL=/d' /opt/seebuyget/.env && echo 'GLOS_GEOCODER_URL=$URL' >> /opt/seebuyget/.env"
    echo "    C. the API started on it:"
    echo "      cd /opt/seebuyget && docker compose up -d api"
    echo
  else
    echo "  It answers:       NOT YET — the line for the platform's .env is printed here once it does."
    echo
  fi
  running="no"
  if systemctl is-active --quiet "$UNIT" 2>/dev/null; then running="YES, since $(systemctl show -p ActiveEnterTimestamp --value "$UNIT")"; fi
  echo "  A refresh running now:  $running"
  if [[ -f last-refresh ]]; then
    echo "  The last refresh:       $(setting_last when) — $(setting_last result)$( [[ -n "$(setting_last why)" ]] && printf ': %s' "$(setting_last why)" )"
  else
    echo "  The last refresh:       none finished yet"
  fi
  echo "  The next refresh:       $(systemctl show -p NextElapseUSecRealtime --value seebuyget-geocoder-refresh.timer 2>/dev/null || echo '?') (the first Sunday of each month)"
  echo
  if [[ "$running" != no ]]; then
    echo "  What the refresh is doing (the newest lines last):"
    journalctl -u "$UNIT" -n 8 --no-pager -o cat 2>/dev/null | sed 's/^/      /' || true
    echo
  fi
}
setting_last() { { grep -E "^$1=" last-refresh 2>/dev/null || true; } | tail -n 1 | cut -d= -f2-; }

case "${1:-status}" in
  status) status ;;
  refresh) refresh ;;
  check-countries) check_countries ;;
  refresh-now)
    if systemctl is-active --quiet "$UNIT"; then
      echo "A refresh is already running. 'seebuyget-geocoder status' says how far it is."
    else
      systemctl start --no-block "$UNIT"
      echo "A refresh has started in the background; closing this window does not stop it."
      echo "The search goes on answering meanwhile. 'seebuyget-geocoder status' says how far it is."
    fi
    ;;
  countries)
    named="$(countries)" || exit 1
    if [[ -z "$named" ]]; then echo "None: no country takes sign-ups on $SITE yet, and .env has no COUNTRIES line."; else cut -f1 <<<"$named" | tr '\n' ' '; echo; fi
    ;;
  *) echo "Use: seebuyget-geocoder [status | refresh-now | countries | refresh]" >&2; exit 2 ;;
esac
