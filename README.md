# Who Do You Know?

A party game. Two players argue that they know a mystery person. Only one of them is a Facebook friend of that person. Everyone else votes. See [DESIGN.md](DESIGN.md) for the rules.

## Run locally

```sh
pnpm install
pnpm dev
```

Without Upstash variables, the app keeps all state in memory. A restart deletes all rooms.

## Deploy to Vercel

1. Import the repository in Vercel.
2. Add Upstash Redis from the Vercel Marketplace. This sets `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
3. Deploy.

## Import friend lists

Do these steps on your own laptop, not on the server.

1. Run `pnpm exec playwright install chromium` one time.
2. Open the deployed app and click **Create room**. The admin page shows the room code and the admin key.
3. Copy `.env.example` to `.env.local`. Set `APP_URL` and `ROOM_ADMIN_KEY`.
4. Run `pnpm scrape login`. Log in to Facebook in the browser that opens, then close it. The session stays in `.fb-profile/`.
5. Run `pnpm scrape me --room ABCD`. This loads your friends into the player autocomplete.
6. Add the players on the admin page.
7. Run `pnpm scrape players --room ABCD`. Run it again to retry failed players. Add `--force` to import all players again.

The scraper saves each list in `.fb-cache/`. Later runs upload the saved list and do not open Facebook. Add `--force` to read Facebook again.

## Play

1. Show the admin page on the big screen. Viewers scan the QR code and pick a nickname. Players pick their name.
2. Click **Start round 1**. Each turn has three steps: **Open the vote**, **Close the vote and reveal**, **Next**.
3. To enter votes by hand, open **Enter votes by hand** while the vote is open.
4. After the round, click **Continue playing** for one more round, or **Finish**. **Finish** starts a tiebreaker when a tie changes places 1, 2 or 3.

## Test

```sh
pnpm test
pnpm typecheck
```
