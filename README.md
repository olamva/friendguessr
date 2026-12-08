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

1. Run `pnpm exec playwright install chromium` and `pnpm scrape login` one time. Log in to Facebook in the browser that opens, then close it. The session stays in `.fb-profile/`. Run `pnpm scrape login` again when an import fails with "Facebook is not logged in". Other runs use a headless browser, so you can use the Mac while it scrapes.
2. Open the app on your phone and click **Lag rom** to open the admin page. Click **Spill med** to play in the same view. Open the app on the big screen, enter the room code, and click **TV-visning**.
3. Run the scrape command that the admin page shows, from the main checkout on your Mac. It loads all saved friend lists into the player search, then imports each player who joins or who you add. Keep it running while players join.

On production, the command includes `--url https://vennegjett.ola-vassbotn.no`. Without `--url` or `APP_URL`, the scraper sends to `http://localhost:3000`.

On production, the VM starts the scraper on your Mac when a room is created and when a player joins. The VM connects with SSH over Tailscale to the host in `MAC_SSH`. The key of the VM can only run `launchctl kickstart` for the launchd job `com.olavassbotn.who-do-you-know.scraper`. The job runs `pnpm scrape pending` in the main checkout. It imports each waiting player in all open rooms, then stops. No process of the app runs on the Mac between imports. Facebook never sees the VM.

Keep the Mac awake while players join. If the VM cannot reach the Mac, the big screen shows the scrape command.

Set up the Mac one time:

1. Turn on Remote Login in System Settings → General → Sharing, and log in to Tailscale.
2. Load the launchd job:

   ```sh
   cp scraper/com.olavassbotn.who-do-you-know.scraper.plist ~/Library/LaunchAgents/
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.olavassbotn.who-do-you-know.scraper.plist
   ```

3. Add the public key of the VM to `~/.ssh/authorized_keys` with a forced command:

   ```
   command="launchctl kickstart gui/501/com.olavassbotn.who-do-you-know.scraper",restrict,from="100.64.0.0/10" ssh-ed25519 AAAA... who-do-you-know-vm
   ```

Set up the VM one time:

1. Install Tailscale and run `sudo tailscale up`.
2. As the user `who-do-you-know`, create the key `~/.ssh/mac` with `ssh-keygen -t ed25519 -N "" -f ~/.ssh/mac -C who-do-you-know-vm`, and add this host to `~/.ssh/config`:

   ```
   Host mac
     HostName olabook-pro
     User olavassbotn
     IdentityFile ~/.ssh/mac
     StrictHostKeyChecking accept-new
   ```

3. Put `MAC_SSH=mac` and `SCRAPER_KEY` in `/etc/who-do-you-know/env`. Put the same `SCRAPER_KEY` in `.env.local` of the main checkout on the Mac.

The log on the Mac is in `~/Library/Logs/who-do-you-know-scraper.log`.

The scraper saves each list that has friends in `.fb-cache/`. Later runs upload the saved list and do not open Facebook. Add `--force` to read Facebook again. Tap a `Feilet` or `Skjult liste` mark on the admin page to import that player again.

## Play

1. Players scan the join QR code on the big screen. Each player searches for their name and picks it. When the search finds nothing, the player pastes the URL of their Facebook profile. A player that you added picks their name. Only one phone can pick a name. A game needs at least 3 players. Players can also join during the game.
2. Run each turn from the admin page on your phone: **Vis bilde**, **Vis svar**, then **Neste**. **Vis bilde** also opens the vote. A player can vote one time in each turn.
3. After each turn, the podium shows. Click **Fortsett** for the next turn or **Vis sluttresultat** to finish. When each player has been on stage, only **Vis sluttresultat** shows. After the result, click **Spill igjen** or **Nye spillere**. A tie for 1st place starts a tiebreaker: two tied players go on stage, and the other players vote. The loser drops out until one player is left.

## Test

```sh
pnpm test
pnpm typecheck
```
