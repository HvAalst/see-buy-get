# Running and deploying SeeBuyGet with Docker

One Compose stack, two containers, the same on a laptop and on a server. `.env` decides which:

| | Laptop | Server (DigitalOcean Droplet) |
|---|---|---|
| Settings | `cp .env.local.example .env` | `/opt/seebuyget/.env`, made from `.env.cloud.example` by the first release |
| Compose files | `docker-compose.yml` + `docker-compose.local.yml` | `docker-compose.yml` + `docker-compose.cloud.yml` |
| Public site | http://localhost:8080 | https://`your domain` (Let's Encrypt, automatic) |
| Operator console | http://localhost:8081 | https://`console domain` (optional IP allow-list) |
| API | under `/v1` on the site, and http://localhost:3000 | under `/v1` on the site only |
| API mode | sandbox: no secrets, codes on screen, `/v1/docs`, demo data | production: every secret required |

`.env` selects the second Compose file with `COMPOSE_FILE`, so the commands are the same everywhere:

```bash
cd 04_platform
docker compose up -d --build      # start (builds what changed)
docker compose ps                 # status
docker compose logs -f api        # logs
docker compose restart            # restart
docker compose down               # stop; the data volume stays
```

The same commands are wrapped in [`scripts/app.sh`](scripts/app.sh) (`start|stop|restart|status|logs|seed docker`).
That script also runs the plain-Node dev mode, and in Claude Code it backs `/start`, `/stop` and `/restart`.

```
                 ┌──────────────────────────────────────────────────────────┐
  SBG_PUBLIC ───►│ web (Caddy)                                              │
  _URL           │   /            front door, town pages, help.html         │
                 │   /driver/ /agent/ /send/ /fleet/ /mdp/ /vendor/         │
                 │   /business/   the apps (each falls back to its shell)   │
                 │   /v1/*  ─────────────────► api (NestJS) :3000           │
  SBG_CONSOLE ──►│   the operator console          │                        │
  _URL           │                                 │                        │
                 │            volume api-data ◄────┴────► db (Postgres)     │
                 │            (uploaded files)            volume db-data    │
                 └──────────────────────────────────────────────────────────┘
```

| File | What it is |
|---|---|
| [`docker-compose.yml`](docker-compose.yml) | What both share: the three services (web, api, db) and the volumes |
| [`docker-compose.local.yml`](docker-compose.local.yml) / [`docker-compose.cloud.yml`](docker-compose.cloud.yml) | Ports and API mode for each place; the cloud adds log rotation |
| [`backend/Dockerfile`](backend/Dockerfile) | The API: production unless told otherwise, runs as `node`, health-checked on `/v1/health` |
| [`frontend/Dockerfile`](frontend/Dockerfile) | Builds every app for one address, then serves them with Caddy. Built from the repo root (it ships `help.html`) |
| [`frontend/Caddyfile`](frontend/Caddyfile) | Routing, caching, HTTPS for an `https://` address, `www` sent on, the console's allow-list |
| [`scripts/setup-droplet.sh`](scripts/setup-droplet.sh) | Run once on a new Droplet: Docker, the `deploy` user, the firewall |
| [`scripts/deploy.sh`](scripts/deploy.sh) | Puts a release on the server, takes the last one back, says what is running |
| [`geocoder/`](geocoder/) | Our own address search, on a Droplet of its own: not part of this stack, never touched by a release ("Our own address search") |
| [`../.github/workflows/`](../.github/workflows/) | `ci.yml` tests every pull request; `deploy.yml` tests, builds and releases every push to `main` |

**What must not be lost:** two volumes. `db-data` is Postgres, and holds every record: sign-ins, wallets, prepaid
balances, parcels, loads, the books. `api-data` holds uploaded media and documents as files. The API is a single
instance by design: never run more than one `api` container. Told to stop, it answers what is in hand and writes
what is in memory first (`src/main.ts`); a write is in Postgres before the request that made it is answered.

**Postgres comes with the stack** (`db`, Postgres 16; its port is not published, so only the API reaches it). Its
password is `POSTGRES_PASSWORD` in `.env`: on a laptop a default, on a server its own, made by `scripts/deploy.sh`
on the first release like the other secrets. It must not change once there is data. **A store that ran on files
moves in by itself:** the first time the API starts against an empty Postgres, each collection's file under
`/data` is copied in, in order, and renamed `*.moved-to-postgres` (kept, never copied twice). A release from
before Postgres cannot be rolled back to on a server that has moved: it would read the files, and they have moved.

**The site's address is part of the web image.** The apps call the API at `SBG_PUBLIC_URL`/v1, and that address is
baked in at build time. A web image built for the laptop does not work on the server, and the other way round:
build it where it runs, or with that place's `.env`. The image carries the address it was built for, and
`scripts/deploy.sh` will not start one on a server whose `.env` says another.

## On a laptop

```bash
cd 04_platform
cp .env.local.example .env
docker compose up -d --build
docker compose exec api node scripts/seed-demo.mjs     # demo data + the sign-in sheet
```

Ports 3000, 8080 and 8081 are on 127.0.0.1 only. The dev mode (`scripts/app.sh start dev`) also uses port 3000,
so run one or the other.

## On a DigitalOcean Droplet

Two choices, each with a default:

- **What stands in front.** By default nothing: the domain's `A` records point straight at the Droplet, and Caddy
  gets its certificates from Let's Encrypt itself (`CADDY_EDGE=direct`). Or Cloudflare's proxy: see
  "Behind Cloudflare" below.
- **How a release gets there.** By default from GitHub: every push to `main` is tested, built into two images, and
  put on the server by `scripts/deploy.sh`, which puts the old release back if the new one does not start. Or by
  hand, building on the Droplet itself: see "By hand on the Droplet" below.

### Releases from GitHub

**When a run fails before any test** (GitHub could not fetch the code: "Could not connect to server", "early EOF"), run
it again from the repository's Actions tab ("Re-run all jobs", or "Run workflow" on Deploy). Pushing an empty commit does
not start it: a push releases only when it changes a file the workflow watches (`04_platform/**` and the few paths listed
in deploy.yml). The test database is fetched from three stores in turn, three rounds long; "The test database could not be
fetched" means all three refused, and the same applies: run it again.

**1. A Droplet.** Ubuntu 24.04 LTS, **2 GB RAM or more**, the region nearest the people using it, your own SSH key,
**Backups on**, IPv6 off (this setup answers over IPv4; behind Docker an IPv6 caller would not be seen by its own
address, and the sign-in limits would count all of them together). Note its IP. Nothing is built on it: the images
are built by GitHub.

**2. The names.** At the domain's DNS (MijnDomein: the arrow by the domain → *Beheren* → *DNS instellen*), an `A`
record each, pointing at the Droplet:

| Type | Name | Value |
|---|---|---|
| `A` | `@` (the domain itself) | the Droplet's IP |
| `A` | `www` | the Droplet's IP |
| `A` | `ops` (the console) | the Droplet's IP |

**And delete every `AAAA` record and any wildcard (`*`) record that points elsewhere** — a registrar's parking page
usually has both. Where an `AAAA` record exists, Let's Encrypt checks the name over IPv6 first, reaches the old
address, and issues no certificate. Leave the `TXT` (SPF) and `_dmarc` records; email changes them later.

**3. A key for the deploy** — only for the workflow, not your own. Keep it out of the repository's folder; asked
for a passphrase, press Enter twice (the workflow cannot type one):

```bash
ssh-keygen -t ed25519 -C "seebuyget-deploy" -f ~/.ssh/seebuyget-deploy
```

**4. Make the Droplet ready**, once, from the repository root:

```bash
scp 04_platform/scripts/setup-droplet.sh root@<IP>:
ssh root@<IP> "bash setup-droplet.sh '$(cat ~/.ssh/seebuyget-deploy.pub)'"
```

(PowerShell: the same two lines, with `Get-Content $HOME\.ssh\seebuyget-deploy.pub` in place of `cat …`.) It
installs Docker, makes the `deploy` user the workflow signs in as, opens the firewall for 80, 443 and SSH only,
makes `/opt/seebuyget`, and prints the two values for the next step.

**5. Tell the repository.** GitHub → Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|---|---|---|
| variable | `SBG_PUBLIC_URL` | `https://seebuyget.com` — the site, nothing after the name |
| variable | `SBG_CONSOLE_URL` | `https://ops.seebuyget.com` |
| variable | `SBG_REDIRECT_HOSTS` | `www.seebuyget.com` — names sent on to the site, spaces between |
| variable | `DEPLOY_HOST` | the Droplet's IP — printed by step 4 |
| variable | `DEPLOY_KNOWN_HOSTS` | the server's own key — printed by step 4, the whole line |
| secret | `DEPLOY_SSH_KEY` | the whole of `~/.ssh/seebuyget-deploy` |
| variable (optional) | `CONSOLE_ALLOW_IPS` | the networks staff work on, e.g. `203.0.113.7 198.51.100.0/24` |

Until `DEPLOY_HOST` is set, a push to `main` is tested and nothing more.

**6. The first release.** Actions → Deploy → Run workflow (or push to `main`). The last step asks the site for
`/v1/health` from outside; when it is green, the site is up. That first release makes `/opt/seebuyget/.env` from
`.env.cloud.example`, writes the addresses into it, and **makes every secret the server needs, there, on the
server**. Every later release only fills in what is empty in it — a secret a new release needs — and never changes a
value that is there.

**7. Straight after the first release — three things nobody else can do.**

- **Copy `.env` somewhere safe** (a password manager), then delete the copy from your machine:

  ```bash
  scp deploy@<IP>:/opt/seebuyget/.env seebuyget.env
  ```

  The vault key and the two peppers can never be changed or made again once real data exists: without them, what
  is stored cannot be read — nor can any backup of it.
- **The first member of staff.** Open the console address, use the setup-key link under the sign-in form, and enter
  `GLOS_CLIENT_SECRET` from `.env`. See `frontend/README.md`, "The operator console's entrance".
- **Texts and email.** Until Twilio is in `.env`, nobody can sign up or reset a PIN; staff beyond the first are
  invited by email (ZeptoMail). Fill in those lines of `/opt/seebuyget/.env`, then start the API on them:

  ```bash
  ssh deploy@<IP> "cd /opt/seebuyget && docker compose up -d"
  ```

- **Email of a country's own** (support@ and finance@ on a part of our domain per country). Not needed to start: until it is set
  up, every email leaves from our own sender. The steps, once and per country, are in `mail-in/README.md`.

**Every release** after that: tests, two images to GitHub's container registry, then `scripts/deploy.sh` on the
server — it fetches them, refuses a web image built for another address, copies the data with the API stopped
(`backups/`, the newest seven), starts the release, and **puts the one before back by itself if it does not come
up**. While the API restarts — a few seconds — a call waits for it rather than failing. To make every release wait
for a yes: Settings → Environments → `production` → Required reviewers.

**On the server:**

```bash
ssh deploy@<IP>
cd /opt/seebuyget
./deploy.sh --status              # which release is running, and which ran before
docker compose logs -f api        # what the API is saying
docker compose up -d              # after changing .env: start again on the new values
./deploy.sh --rollback            # back to the release before this one (the code, not the data)
```

An older release: Actions → Deploy → Run workflow, with its full commit id. It is not built again.

**Going back changes the code, not the data.** What the newer release wrote stays written. To put a copy of the
data back (everything since is lost) — the records, then the files:

```bash
cd /opt/seebuyget && docker compose stop api
gunzip -c backups/db-<the file>.sql.gz | docker compose exec -T db psql -U glos -d glos -v ON_ERROR_STOP=1
docker run --rm --user 0 --entrypoint sh -v seebuyget_api-data:/data -v "$PWD/backups:/backups:ro" \
  "$(sed -n 's/^REGISTRY=//p' .env)/api:current" -c 'rm -rf /data/* && tar -xzf /backups/<the file> -C /data && chown -R node:node /data'
docker compose up -d
```

### Behind Cloudflare

The chain: the domain is registered at **MijnDomein**, its DNS is run by **Cloudflare** (with the proxy on, the orange
cloud), and Cloudflare sends visitors on to the **Droplet**.

```
visitor ──HTTPS──► Cloudflare (DNS, proxy, cache) ──HTTPS──► Droplet: Caddy ──► api
                    ▲                                         firewall: only Cloudflare may knock
 MijnDomein: nameservers point at Cloudflare
```

Cloudflare then holds the visitors' connections: it sees the traffic unencrypted, ID photos included. Decide that on
purpose.

With `CADDY_EDGE=cloudflare` in the server's `.env` (and `CLOUDFLARE_API_TOKEN`, and `SBG_REDIRECT_HOSTS` empty:
Cloudflare's own redirect rule sends `www` on), Caddy:

- reads the visitor's address from `CF-Connecting-IP`, but only on connections from Cloudflare's own address ranges,
  which it fetches from Cloudflare and keeps current. The API's sign-in limits, the staff network fence and the
  console allow-list therefore see the visitor, not Cloudflare.
- gets its certificates by writing a DNS record through Cloudflare's API. Let's Encrypt cannot reach a server
  behind the proxy, so this is how Cloudflare can talk to the Droplet over HTTPS in "Full (strict)" mode.

**1. Cloudflare takes over the domain's DNS.**

1. In Cloudflare, *Add a domain* (the Free plan is enough). It copies the records it finds at MijnDomein.
   Check that every **MX and TXT** record came across (email, SPF, DKIM, site verifications): anything missing stops
   working when the nameservers change.
2. At **MijnDomein**: if DNSSEC is switched on for the domain, switch it **off** first. Otherwise the domain stops
   resolving during the move. Then, in the domain's DNS settings, replace MijnDomein's nameservers with the two
   Cloudflare shows you. It usually takes an hour or two, sometimes up to a day. Cloudflare emails you when the
   domain is active.
3. Once it is active: turn DNSSEC on in Cloudflare (DNS → Settings), and paste the DS record it gives you into
   MijnDomein's DNSSEC settings.

**2. Cloudflare settings.**

| Where | Set |
|---|---|
| DNS → Records | `A` `@` → the Droplet's IP, **Proxied**. `A` `ops` (the console) → the same IP, **Proxied**. Optional: `CNAME` `www` → `@`, Proxied |
| SSL/TLS → Overview | **Full (strict)**. Never "Flexible": that sends the traffic on to the Droplet unencrypted |
| SSL/TLS → Edge Certificates | Always Use HTTPS **on**, Minimum TLS 1.2 |
| Speed → Optimization | Rocket Loader **off**: it rewrites the pages' scripts and breaks the apps |
| Rules → Redirect Rules | if you added `www`: the "Redirect from WWW to root" template |
| My Profile → API Tokens | *Create Token* → template **Edit zone DNS**, zone: your domain only. Goes in `.env` as `CLOUDFLARE_API_TOKEN` |

Record emails (ZeptoMail's DKIM and return-path records, when email is set up) are **DNS only** (grey cloud):
Cloudflare cannot proxy anything but web traffic.

**3. A DigitalOcean firewall that admits only Cloudflare.** Otherwise anybody who learns the Droplet's IP walks
around Cloudflare and its protection. Ports 80/443 accept Cloudflare's ranges only. **SSH:** with releases from
GitHub, the workflow signs in from GitHub's own machines, whose addresses are many and change — so port 22 stays
open, and the deploy key is the only way in (`setup-droplet.sh`). Releasing by hand, SSH can accept your own address
only. Outbound must stay open: Caddy talks to Cloudflare and Let's Encrypt, and the API to Twilio and ZeptoMail.
With [`doctl`](https://docs.digitalocean.com/reference/doctl/), from your own machine:

```bash
CF=$( (curl -s https://www.cloudflare.com/ips-v4; echo; curl -s https://www.cloudflare.com/ips-v6) | grep . | sed 's/^/address:/' | paste -sd, -)
doctl compute firewall create --name seebuyget-web --droplet-ids <droplet id> \
  --inbound-rules "protocol:tcp,ports:22,address:<your IP>/32 protocol:tcp,ports:80,$CF protocol:tcp,ports:443,$CF" \
  --outbound-rules "protocol:tcp,ports:all,address:0.0.0.0/0,address:::/0 protocol:udp,ports:all,address:0.0.0.0/0,address:::/0 protocol:icmp,address:0.0.0.0/0,address:::/0"
```

(For releases from GitHub, make the port 22 rule `address:0.0.0.0/0,address:::/0`.) Or the same by hand under
Networking → Firewalls. Cloudflare's ranges change rarely: if they do (they announce it), run
`doctl compute firewall update` with the same rules.

**4. The console's gate (recommended): Cloudflare Access.** In Zero Trust → Access → Applications, add a
*self-hosted* application for the console's domain, with a policy listing the staff's email addresses. A stranger
then gets Cloudflare's login page, never ours. It is free for up to 50 users. With it in place, leave
`CONSOLE_ALLOW_IPS` unset.

### By hand on the Droplet

Without GitHub: the code is cloned on the Droplet and built there (2 GB RAM or more — the web image builds eight
apps, which a 1 GB Droplet runs out of memory on). The "Docker" image in the Marketplace has Docker installed.

**1. The code and its settings.**

```bash
git clone <this repo> seebuyget && cd seebuyget/04_platform
cp .env.cloud.example .env
# Fills in each secret that is EMPTY. One that is set is left alone, so running this twice changes nothing.
for k in GLOS_AUTH_SECRET GLOS_VAULT_KEY GLOS_PHONE_PEPPER GLOS_IDENTITY_PEPPER GLOS_FUNDING_SECRET \
         GLOS_LABEL_KEY GLOS_DISCLOSURE_KEY GLOS_VAPID_PRIVATE GLOS_CLIENT_SECRET; do
  sed -i "s|^$k=$|$k=$(openssl rand -hex 32)|" .env
done
nano .env          # the two addresses, Twilio, ZeptoMail (and CLOUDFLARE_API_TOKEN behind Cloudflare)
chmod 600 .env
```

Keep a copy of `.env` somewhere safe (a password manager). The vault key and the two peppers can never be
changed or regenerated once real data exists: without them, what is stored cannot be read.

**What stands locked in the database** (`GLOS_SEAL_RECORDS`, `on` or `off`; left out, the release decides): records that name a
person beside their account or papers, such as where somebody is paid, driving licences, companies and their papers, and the
photos of an ID, are kept locked with a key made from `GLOS_VAULT_KEY`. A server started with another vault key does not open
them and says which record it was. `off` stops locking what is written from then on; what is locked already is still read. What
to do when data has leaked: `05_engineering/data-leak-plan.md`.

**2. Start it.**

```bash
docker compose up -d --build
docker compose ps                 # api: healthy, web: healthy
docker compose logs -f api        # a missing secret is named here, and the API will not start without it
docker compose logs -f web        # "certificate obtained successfully" for each name
```

**3. The first member of staff**, as in step 7 above.

**4. Rebuild the web image once,** now that the API is live: `docker compose up -d --build web`. The front page's
town pages are fetched from the API while building, and on the very first build there was no API to ask.

**Updating:**

```bash
cd seebuyget && git pull && cd 04_platform
docker compose up -d --build
```

The API restarts in a few seconds; its data stays in the volume. Rebuild `web` whenever towns change (a nightly
cron of `docker compose up -d --build web` is plenty).

**Building somewhere else** (a laptop) instead of on the Droplet: with the cloud `.env` (so the web image gets the
server's address), set `REGISTRY` (e.g. a DigitalOcean Container Registry, `registry.digitalocean.com/<name>`) and
`TAG`, then `docker compose build && docker compose push` there, and `docker compose pull && docker compose up -d`
on the Droplet. On an Apple-silicon Mac, build with `DOCKER_DEFAULT_PLATFORM=linux/amd64` (Droplets are x86).

### Road distances

Prices by zone, drivers' pay per km and arrival times read distances from `GLOS_ROUTER_URL` where it is set, and
estimate them (the straight line × 1.35) where it is not. Since 2026-11-08 the stack can run its own routing engine:
OSRM with the roads of the countries the network routes in — Kenya and the Netherlands to start — from OpenStreetMap
(map data © OpenStreetMap contributors, ODbL). Its map is made every Sunday by the GitHub workflow **Road maps**
(`.github/workflows/roads.yml`, where the countries are listed) into the image `roads`, beside the API's; every
release fetches the newest. A place more than 2 km from any road it knows (a country not on the map) is estimated, never
measured along some other country's roads.

To switch it on:

1. On GitHub: **Actions → Road maps → Run workflow**, once, and wait for it to finish (about half an hour) — or wait
   for Sunday.
2. On the server: `free -m` — the engine needs about 3 GB of memory for Kenya and the Netherlands (it is capped at
   `ROADS_MEMORY`, 3g). Short of that, resize the Droplet first.
3. In `/opt/seebuyget/.env`, add the two lines:

   ```
   COMPOSE_PROFILES=roads
   GLOS_ROUTER_URL=http://osrm:5000
   ```

4. The next release starts it — or, at once: on GitHub, **Actions → Deploy → Run workflow**, the field left empty.
   Not by hand on the server: between releases it is signed out of the image store, so it cannot fetch the map itself.

The console's **Connections** screen says whether the routing server answers, and what became of the last time it was asked. A price card made ready while it answers keeps
the road distances between its zones, frozen with the card; a card already approved keeps the distances it was approved
with. To switch it off, take the two lines out and `docker compose up -d --remove-orphans api`: everything goes back to
the estimate.

#### The road engine on a server of its own

The engine holds its whole map in memory (about 3 GB for Kenya and the Netherlands), which a 4 GB server cannot
spare beside the platform. Since 2026-12-01 it can run on a Droplet of its own, and the platform is pointed at it:

1. On DigitalOcean, create a Droplet: Ubuntu, 4 GB of memory, in the **same region and the same VPC network** as the
   platform’s. No volume, no backups needed: it holds nothing that cannot be fetched again.
2. Open its **Console** and run, as root:

   ```
   curl -fsSL https://raw.githubusercontent.com/HvAalst/see-buy-get/main/04_platform/scripts/setup-roads-droplet.sh | bash
   ```

   It installs Docker, starts the engine with the newest map, waits until it answers, and prints the address to set.
   It refuses a Droplet with no private address: the engine has no password, so it listens on the private (VPC)
   address only, never on the internet. It fetches the new map by itself every Sunday at 05:00 UTC.
3. On the platform’s server, in `/opt/seebuyget/.env`: take out `COMPOSE_PROFILES=roads`, and set
   `GLOS_ROUTER_URL=http://<the private address it printed>:5000`.
4. On GitHub: **Actions → Deploy → Run workflow**, the field left empty. The release stops the engine that ran
   beside the platform, and the API asks the new one.
5. In the console, **Connections → Check now**.

While that Droplet is down or being rebuilt, the platform estimates distances as it did before; nothing else stops.
The map's image (`roads`) may be fetched by anybody, without signing in: it holds OpenStreetMap's roads and nothing of
ours, which is why that Droplet needs no key to the image store.
A bigger map (more countries in `.github/workflows/roads.yml`) means resizing that Droplet only, and running the
script again with `ROADS_MEMORY=6g` before `bash`.

### Our own address search

When somebody types an address (to find the nearest shops, to place a shop or a stop), the platform asks an address
service. Until this is set up, that is OpenStreetMap's own (`https://nominatim.openstreetmap.org`, the default in
`docker-compose.cloud.yml`), which allows light use only: one question a second for the whole platform. Since
2026-12-09 (the owner: "run our own (G1)") the platform can ask **our own**: Nominatim, the same software, on a
Droplet of its own beside the platform's, reached over the private network only, and asked as fast as people type.
Map data © OpenStreetMap contributors (ODbL).

**What it holds.** The addresses, down to house numbers, of every country that takes sign-ups on the site — read from
the site's own list of countries (`/v1/sbg/countries`), so a country switched on in the console is imported the next
morning, by itself. It holds nothing of
ours, and nothing that cannot be fetched again: no backups needed.

**The size: Basic Droplet, Regular, 8 GB memory / 4 CPUs / 160 GB disk — $48 a month** ($0.07143 an hour; DigitalOcean's
price page, read 2026-12-09: https://www.digitalocean.com/pricing/droplets). Why that one:

- The search must never go dark during the monthly refresh, so the new import runs **beside** the database that answers,
  and for a few hours there are two. Nominatim needs at least 2 GB for one
  (https://nominatim.org/release-docs/latest/admin/Installation/), so 8 GB is the smallest size that holds both with room
  to spare. The setup refuses a smaller Droplet rather than run one that would fail mid-refresh.
- Disk: an import takes about ten times its countries' file while it runs, and keeps about half of that (Nominatim's own
  table: https://nominatim.org/release-docs/latest/admin/Import/). It imports the `full` style: addresses down to the
  house number AND the names of places (shops, malls, landmarks), because in Kenya and Ethiopia an address is often
  "near" a landmark; the table puts that at about a quarter more than addresses alone. The Netherlands' file is 1.3 GB
  (Geofabrik, 2026-12-09); with Kenya, Bulgaria, Romania and Ethiopia added it is about 2.3 GB, so about 30 GB while
  importing. 160 GB leaves room for both databases and for more countries.
- 4 CPUs: the import uses three, and one stays with the database that answers.
- A country as large as Germany (4.6 GB) would need the next size up (16 GB, $96 a month); the refresh says so in words if
  it runs short.

**How it is built** ([`geocoder/`](geocoder/)): two databases, *blue* and *green*, and a small *door* in front that sends
every question to one of them. Each month the countries are imported afresh into the other one; it is checked (Nominatim
says OK, and every country has at least a thousand streets and houses, and finds its own name); only then does the door
turn to it, without dropping a question, and the old one is deleted. If anything fails, the one answering goes on
answering. The image is pinned (`mediagis/nominatim:5.3.3-2026-10-26T11-48`, Nominatim 5.3.3).

#### Setting it up

1. On DigitalOcean, open **Droplets** and note the **region** of the platform's Droplet.
2. Click **Create → Droplets**.
3. **Region**: the same region as the platform's Droplet.
4. **VPC network**: the same one as the platform's Droplet. If the platform uses the region's default, leave the default.
5. **Image**: Ubuntu 24.04 (LTS) x64.
6. **Size**: Basic → Regular → **8 GB / 4 CPUs / 160 GB SSD**, $48/mo.
7. **Authentication**: your SSH key, the same as for the platform's Droplet. No password.
8. **Backups**: leave off.
9. **Hostname**: `seebuyget-geocoder`. Click **Create Droplet**, and wait until it shows an address.
10. Open **Networking → Firewalls** and click **Create Firewall**. Name: `seebuyget-geocoder`.
11. Under **Inbound Rules**, leave the **SSH** rule as it is: the Droplet's Console needs it.
12. Click **New rule → Custom**. Protocol **TCP**, port **8080**.
13. In that rule's **Sources**, remove **All IPv4** and **All IPv6**, then type the platform Droplet's name and pick it.
    Now only the platform's Droplet may ask the search.
14. Leave **Outbound Rules** as they are: the server fetches the maps and the programs from the internet.
15. Under **Apply to Droplets**, type `seebuyget-geocoder` and pick it. Click **Create Firewall**.
16. Open the `seebuyget-geocoder` Droplet, then **Access → Launch Droplet Console**.
17. Paste this line and press Enter:

    ```
    curl -fsSL https://raw.githubusercontent.com/HvAalst/see-buy-get/main/04_platform/geocoder/setup-geocoder-droplet.sh | bash
    ```

    It goes through seven steps, says each one, and ends with **Set up.** The first import then runs by itself, for some
    hours. You can close the Console.
18. Some hours later, open the Console again (step 16), type `seebuyget-geocoder status` and press Enter.
19. When it says **It answers: YES**, it also prints the one line for the platform's settings
    (`GLOS_GEOCODER_URL=http://10.…:8080`) and, below it, three lines marked **A**, **B** and **C**, ready to paste. Leave
    this Console open. If it says **NOT YET**, try again later; if it says the last refresh **failed**, the words after it
    say why.

#### Checking it answers, from the platform's Droplet

20. In a second browser tab, open the **platform's** Droplet, then **Access → Launch Droplet Console**.
21. From the search's Console, copy line **A** (it starts with `curl -s http://10.`). Paste it into the platform's Console
    and press Enter. It answers **OK**. Nothing, or a wait that ends in an error, means the firewall (steps 12–13) or the
    region and network (steps 3–4) are not the same.

#### Switching the platform over

22. Copy line **B** (it starts with `sed -i`), paste it into the platform's Console and press Enter. It takes out any
    earlier `GLOS_GEOCODER_URL` line and adds ours to `/opt/seebuyget/.env`. It prints nothing.
23. Copy line **C** (`cd /opt/seebuyget && docker compose up -d api`), paste it into the platform's Console and press
    Enter. The API restarts on the new setting in a few seconds; nothing else stops.
24. In a browser, open `https://seebuyget.com/v1/sbg/geocode?q=Damrak%201%2C%20Amsterdam&country=NL`. It shows a place
    with `"confidence":"exact"`: the platform finds a house number. (Line A already showed that ours is the one it
    reaches; this shows the API asks it.)

#### Going back to OpenStreetMap's own

1. On the platform's Droplet Console, paste and press Enter: `sed -i '/^GLOS_GEOCODER_URL=/d' /opt/seebuyget/.env`
2. Then: `cd /opt/seebuyget && docker compose up -d api`

With the line gone, the platform asks OpenStreetMap's own again (the default in `docker-compose.cloud.yml`). To stop paying
for ours, destroy the `seebuyget-geocoder` Droplet afterwards. While ours is down or being rebuilt with the line still set,
an address is found from the built-in list of towns where it can be, and a pin on the map always works.

#### The monthly refresh

On the **first Sunday of every month at 02:00 UTC** the server imports the countries afresh and switches over when the new
import answers (above). Nothing to do. On the search's Droplet Console:

- `seebuyget-geocoder status` — whether it answers, the map's date, the countries, the last and the next refresh.
- `seebuyget-geocoder refresh-now` — a refresh now, in the background. A country switched on in the console starts one by
  itself the next morning (03:30 UTC); this is for sooner. Until it is imported, addresses in that country are found only
  from the built-in list of towns (a pin on the map always works).
- `seebuyget-geocoder countries` — the countries the next refresh would import.

To import other countries than those that take sign-ups, put them in the server's own settings: on the search's Console,
`echo 'COUNTRIES=NL KE' >> /opt/seebuyget-geocoder/.env`, then `seebuyget-geocoder refresh-now`. A newer Nominatim is a new
pin in `geocoder/docker-compose.yml`, then step 17 again: the next refresh imports with it.

### Backups

The two volumes are the business. Three things keep them, each against another accident:

| What | Against | Who sets it up |
|---|---|---|
| **The nightly copy**, in object storage in another region | the server or its data centre lost, a mistake found days later | you, once: below |
| **Droplet backups** (DigitalOcean, the Droplet › Backups) | a disk lost; somebody who got into the server and deleted things, the copies with them | you, once: a switch |
| `/opt/seebuyget/backups/`: the data before each of the last seven releases | a release that went wrong | nobody: `deploy.sh` |

**The nightly copy.** At 01:30 UTC the API reads every record in one snapshot of the database, while everything runs,
and every photo and paper that is not in the space yet. All of it is locked (AES-256-GCM, `BACKUP_LOCK`) before it leaves the
server. A night is kept 30 days (`BACKUP_DAYS`), never fewer than the last seven. A try that failed is made again
every hour. Once a week, and after every copy asked for by hand, the newest copy is fetched and put back in an empty
database beside the live one, every collection counted, and that database is dropped again. The console says how it
stands on Connections; a missed night, a copy that does not go back, and a live server without a second place are told to
the administrators who work in every country.

To switch it on:

1. DigitalOcean › Create › Spaces Object Storage: a region **other than the Droplet's** and in the same legal area
   (Droplet in Frankfurt: Amsterdam), standard storage, no CDN, a name. File listing stays private.
2. Spaces Object Storage › Access Keys › Create Access Key: *Limited Access*, only this bucket, *Read/Write/Delete*. The secret
   is shown once.
3. On the server, in `/opt/seebuyget/.env`: `BACKUP_URL` (the bucket's *Origin Endpoint*), `BACKUP_KEY_ID`,
   `BACKUP_KEY_SECRET`. `BACKUP_LOCK` is there already: the release that brought this made it.
4. `docker compose up -d`. The first copy is made and tested within minutes: Console › Connections, “The nightly copy”.
5. **Keep `.env` in your password manager again** (step 7). Without `BACKUP_LOCK` no copy can be opened, by anybody.

**Putting a night back**, on this server or on a new one:

```bash
cd /opt/seebuyget
./deploy.sh --restore                       # the nights there are
./deploy.sh --restore 20261229T013000Z      # that night: asks once more, stops the API, keeps what is here, puts it back
```

Everything done since that night is gone, and has to be done again; so has what people asked to have deleted since. A new
server: `setup-droplet.sh`, the old server's `.env` in `/opt/seebuyget/` first, a release from GitHub, then the two lines above.

**By hand**, for whoever wants a copy on their own machine — neither is locked, so treat them as the live data:

```bash
docker compose exec -T db pg_dump -U glos -d glos --clean --if-exists | gzip > db-$(date +%F).sql.gz
docker run --rm -v seebuyget_api-data:/data -v "$PWD":/out alpine \
  tar czf /out/api-data-$(date +%F).tgz -C /data .
```

None of these hold `.env`: keep that copy yourself (step 7).

### Worth knowing

- **Cloudflare caches** what it may: the apps' fingerprinted files for a year (Caddy says so), and the pages and service
  workers not at all (Caddy says `no-cache`). There is nothing to purge after a deploy.
- **Something wrong only through Cloudflare?** Set the record to DNS only (grey cloud) for a minute and try the site
  directly. Caddy's certificate is a real Let's Encrypt one, so the site works the same either way (the firewall in
  step 3 must let you through for that).
- **Logs** rotate at 10 MB × 5 per container. `docker compose logs --since 1h web` for requests.
- **The public pages** search engines read — the towns, the logistics directory and its country pages, the terms, data
  notice and cookie statement — are made when the web image is built, from what the live API says then: the first
  release has none, and a release's own new pages are built while the release before it still answers. **Every night
  at 03:30 Nairobi time** the Deploy workflow reads the live pages against the live API
  (`frontend/scripts/pages-stale.mjs`); where they differ, it builds the web image of the release the server RUNS again
  with fresh pages and puts that release on again — the API is not stopped, nothing is tested again, and a release that
  came in meanwhile is never taken back. Run `node frontend/scripts/pages-stale.mjs https://<the site>` to see what it
  would find; to refresh the pages now, run the Deploy workflow by hand with the release left empty.
- **Nothing watches the site.** DigitalOcean's monitoring can alert on the Droplet; an uptime check on `/v1/health`
  is the first thing to add.
- **One API server per database, always.** Each server holds the wallets and the books in memory and writes them
  through; two against the same database would write over each other's money. So the first claims the database (a
  Postgres advisory lock) and a second one waits 15 seconds for it to stop, then refuses to start and names the
  session that holds it. A server that loses its lock to another stops. Do not scale the `api` service past one. The
  console shows which process holds it under At a glance → The record, with whether every fingerprint is still whole.
