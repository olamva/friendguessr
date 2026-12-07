# Who Do You Know?

A party game. Two players argue that they know a mystery person. Only one of them is a Facebook friend of that person. Everyone else votes. See [DESIGN.md](DESIGN.md) for the rules.

## Run locally

```sh
pnpm install
pnpm dev
```

Without Upstash variables, the app keeps all state in memory. A restart deletes all rooms.

## Worktrees

A worktree needs no secret file. `pnpm dev` runs without `.env.local`. To use Upstash in a worktree, copy `.env.example` to `.env.local` and fill in the values.
Run a second dev server on another port with `PORT=3001 pnpm dev`. `pnpm dev` stops when its port is in use.
Run `pnpm scrape` only from the main checkout. The Facebook session in `.fb-profile/` and the lists in `.fb-cache/` exist only there.

## Deploy to Vercel

1. Import the repository in Vercel.
2. Add Upstash Redis from the Vercel Marketplace. This sets `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
3. Deploy.

## Import friend lists

Do these steps on your own laptop, not on the server.

1. Run `pnpm exec playwright install chromium` and `pnpm scrape login` one time. Log in to Facebook in the browser that opens, then close it. The session stays in `.fb-profile/`.
2. Open the app on the big screen and click **Lag rom**. Scan the host QR code with your phone to open the admin page.
3. Run the scrape command that the big screen shows. It loads your friends into the player search, then imports each player when you add them. Keep it running while you add players.

The scraper saves each list in `.fb-cache/`. Later runs upload the saved list and do not open Facebook. Add `--force` to read Facebook again.

## Play

1. Players scan the join QR code on the big screen and pick their name. A game needs at least 3 players.
2. Run each turn from the admin page on your phone: **Vis bilde**, **Åpne avstemning**, **Vis svar**, then **Neste**.
3. After the round, click **Neste runde** or **Avslutt**. A tie for 1st place starts a tiebreaker: two tied players go on stage, and the other players vote. The loser drops out until one player is left.

## Test

```sh
pnpm test
pnpm typecheck
```
