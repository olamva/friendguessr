# Who Do You Know?

A party game. Two players argue that they know a mystery person. Only one of them is a Facebook friend of that person. Everyone else votes. See [DESIGN.md](DESIGN.md) for the rules.

## Run locally

```sh
pnpm install
pnpm dev
```

Without `STORE_PATH`, the app keeps all state in memory. A restart deletes all rooms. Set `STORE_PATH=<file>` to keep the state in a SQLite file.

## Worktrees

A worktree needs no secret file. `pnpm dev` runs without `.env.local`.
Run a second dev server on another port with `PORT=3001 pnpm dev`. `pnpm dev` stops when its port is in use.
Run `pnpm scrape` only from the main checkout. The Facebook session in `.fb-profile/` and the lists in `.fb-cache/` exist only there.

## Production

Production runs at https://vennegjett.ola-vassbotn.no on the Oracle Always Free VM `minecraft` (`ssh ubuntu@82.70.43.201`), next to the Minecraft server.

- The unit `who-do-you-know` runs `node server.ts` (Next.js and the room WebSocket) on `127.0.0.1:3100` as the user `who-do-you-know` from `/opt/who-do-you-know`.
- Caddy serves the domain with HTTPS. The site block is in `cloud-init.yaml` of the `minecraft-server` repository.
- The timer `who-do-you-know-deploy` runs `deploy/deploy.sh` every minute. When `origin/main` has a new commit, the script installs, builds, copies the units in `deploy/` and restarts the app. Read the log with `sudo journalctl -u who-do-you-know-deploy -n 50`.
- The game state is in the SQLite file `/var/lib/who-do-you-know/store.db`, so a restart keeps the rooms. A deploy makes the app unavailable for a short time.
- The master admin overview at `/admin` requires `MASTER_ADMIN_KEY` in production. Put `MASTER_ADMIN_KEY=<secret>` in `/etc/who-do-you-know/env` on the VM and restart the service. Locally, `/admin` is open when `MASTER_ADMIN_KEY` is unset.
- The VM reads the private repository with a read-only deploy key in `/home/who-do-you-know/.ssh`.

Set up a new VM one time:

1. Install Node 26 and pnpm to `/usr/local/bin`.
2. Create the system user `who-do-you-know` with a home directory and an SSH key. Add the public key as a read-only deploy key to the repository.
3. Clone the repository as that user to `/opt/who-do-you-know`.
4. Copy the units in `deploy/` to `/etc/systemd/system/`, then run `sudo systemctl enable --now who-do-you-know-deploy.timer who-do-you-know`.

## Import friend lists

Do these steps on your own laptop, not on the server.

1. Run `pnpm exec playwright install chromium` and `pnpm scrape login` one time. Log in to Facebook in the browser that opens, then close it. The session stays in `.fb-profile/`.
2. Open the app on the big screen and click **Lag rom**. Scan the host QR code with your phone to open the admin page.
3. Run the scrape command that the big screen shows, from the main checkout on your Mac. It loads all saved friend lists into the player search, then imports each player who joins or who you add. Keep it running while players join.

On production, the command includes `--url https://vennegjett.ola-vassbotn.no`. Without `--url` or `APP_URL`, the scraper sends to `http://localhost:3000`.

To start the scraper for each new production room automatically, load the launchd agent on your Mac one time:

```sh
cp scraper/com.olavassbotn.who-do-you-know.scraper.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.olavassbotn.who-do-you-know.scraper.plist
```

The agent runs `pnpm scrape rooms` in the main checkout. It reads the room list with the `SCRAPER_KEY` in `.env.local`, and the VM reads the same key from `/etc/who-do-you-know/env`. The log is in `~/Library/Logs/who-do-you-know-scraper.log`. Facebook never sees the VM, because the scraper runs on your Mac.

The scraper saves each list in `.fb-cache/`. Later runs upload the saved list and do not open Facebook. Add `--force` to read Facebook again.

## Play

1. Players scan the join QR code on the big screen. Each player searches for their name and picks it. When the search finds nothing, the player pastes the URL of their Facebook profile. A player that you added picks their name. A game needs at least 3 players.
2. Run each turn from the admin page on your phone: **Vis bilde**, **Vis svar**, then **Neste**. **Vis bilde** also opens the vote. A player can vote one time in each turn.
3. After the round, click **Neste runde** or **Avslutt**. A tie for 1st place starts a tiebreaker: two tied players go on stage, and the other players vote. The loser drops out until one player is left.

## Test

```sh
pnpm test
pnpm typecheck
```
