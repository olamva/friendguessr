# FriendGuessr — Design

## Concept

Two players argue on stage. A mystery person shows on the big screen. Each player says that they know this person. Only one player is a Facebook friend of the person. The other voters pick the player they believe.

## Roles

| Role         | Device                                    | Actions                                                                                                                                                                                                                                                                                                             |
| ------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screen       | TV or projector (`/` and `/present/CODE`) | Joins a room in TV mode with the room code. Shows the join QR code, the turn, the reveal and the leaderboard                                                                                                                                                                                                        |
| Admin        | Phone (`/admin/CODE`)                     | Creates the room, adds players, plays and votes in the same view, starts turns, closes votes, votes for a player who has no phone                                                                                                                                                                                   |
| Master admin | Browser (`/admin`)                        | Lists non-idle games, statuses, and players with imported friend lists. A toggle switches the player list between a table and a graph of the friendships between these players. The node size shows the friend count. The line width shows the mutual friend count. Opens game admin or TV pages, and deletes rooms |
| Player       | Phone (`/play/CODE`)                      | Scans the join QR code or types the room code, picks a name from the list or searches for it, talks on stage, votes when not on stage                                                                                                                                                                               |

When the browser that created the room opens `/present/CODE`, the screen also shows the host QR code and the scraper command while no admin page is open or the scraper is stopped. The admin page also shows the scraper command when the scraper is stopped. The admin page sends the admin key on its WebSocket, and the server counts the open admin sockets.

## Stack

- Next.js (App Router) and TypeScript on one Oracle VM. Use pnpm.
- A SQLite key-value table (`node:sqlite`) holds all state. An imported friend list expires 30 days after the last write. Each other key expires 24 hours after the last write. Without `STORE_PATH`, the table is in memory.
- The `rerolls` table in the same file keeps each rerolled turn with no expiry. Use it to tune the mystery selection.
- `server.ts` runs Next.js with a WebSocket at `/api/rooms/{code}/ws`. It sends the room state when a client connects and after each write to the room. Clients send actions and votes with HTTP POST. The app must run as one process.
- A local Playwright script scrapes Facebook on the admin laptop.

## Friend data import

1. Run `pnpm scrape login`. A browser opens with a persistent profile in `.fb-profile/`. Log in to Facebook by hand. The profile folder holds your session, so `.gitignore` must contain it. All other scraper runs use a headless browser, so no window opens.
2. Run the scrape command that the screen shows. The script reads your own friend list. It uploads your list and each saved list in `.fb-cache/` as one list. The web app uses this list for the player search. The script uploads the list again after each player import.
3. Players join on their phones at any time before the game is finished. Each player searches for their name and picks it. The search matches each word of the query on its own, so "Siri Dahl" finds "Siri Nordmann Dahl". Only one phone can pick a name. The admin can also add players on the admin page with the same search. When the search finds nobody, paste the profile URL of the player.
4. The script keeps running and reads the room. For each new player, it reads the friends page and the "Family and relationships" page, then uploads the result.
5. The admin screen marks each player as `imported`, `hidden list` or `failed`. Tap a `hidden list` or `failed` mark to import the player again. A player with a hidden list must share the list with you, or the game cannot use that player as the real friend.

The script authenticates with the room admin key in `ROOM_ADMIN_KEY`. Put the value in `.env.local`, which `.gitignore` must contain.

Each friend record is `{ id, name, photoUrl }`. The script stores photo URLs, not image files. Facebook photo URLs expire after about 4 days. The app treats an expired URL as no photo. When most URLs in a friend list have expired, the room shows the player as pending, and the script loads the list from Facebook again.

## Candidate filter

A candidate for a turn is a friend of the real player who passes all of these checks:

1. The candidate is not a player.
2. The candidate is not on the family list of the real player.
3. The candidate shares no surname token with the real player. Compare all name tokens after the first name. Ignore case and diacritics. Example: "Kari Vassbotn Hansen" and "Per Hansen" share "hansen".
4. The candidate is not a friend of the decoy player.
5. The candidate did not appear earlier in this game.
6. Prefer candidates that no other player knows. If none exists, allow mutual friends.

## Matchmaking

- At the start, the server makes turns that give each player at least one turn on stage. A player who joins during the game gets a turn with a partner who already played, after the planned turns.
- Shuffle the players and pair them. Avoid pairs that played together before.
- With an odd count, one player talks twice with a new partner. The player with the fewest extra turns gets the next extra turn. A player who joins during the game also gives the partner an extra turn.
- In each turn, pick the real friend from the two players. Balance it so each player is the real friend about half of the time.
- If no candidate passes the filter, swap the roles of the two players. If that also fails, pick a new pair.

## Turn flow

1. **Intro** — The screen and the phones show the two players who present now. The photo stays hidden. The admin shows the photo.
2. **Vote** — The admin shows the photo. This also opens the vote. The screen shows the two players and the photo of the mystery person. The name stays hidden until the reveal. The players talk. All players not on stage vote on their phones. A voter selects a player, then confirms. The server keeps the first confirmed vote and rejects each later vote. The phone hides the choice until the voter shows it. The screen shows no vote count.
3. **Manual votes** — The admin page shows the voters who did not vote yet. The admin opens "Vote for others" and taps the pencil next to a voter to vote for them. A manual vote replaces the phone vote of that voter. Two minutes after the vote opens, the screen shows the voters who did not vote yet in the bottom-left corner.
4. **Reveal** — The admin closes the vote. The screen shows the real friend, the vote split and the points.
5. **Podium** — The screen and the phones show the top 3 players on a podium. The admin picks "Fortsett" for the next turn. When each player has been on stage, "Vis sluttresultat" replaces "Fortsett".

## Scoring

- A player on stage gets the average number of votes they received on each of their stage turns. A player with an extra turn gets the average of both turns, so an odd player count gives nobody an advantage. Scores show with one decimal.
- A voter gets 1 point for each correct guess.

## Final result

- After "Vis sluttresultat", the screen and the phones show the podium and the full leaderboard.
- "Spill igjen" starts a new game in the same room with the same players. "Nye spillere" ends the room and opens a new room with a new code.

## Tiebreaker

- After "Vis sluttresultat", run a tiebreaker only when a tie changes places 1, 2 or 3.
- Two tied players play one duel. A new mystery person is a friend of one of them. The player with the most votes takes the higher place.
- Three or more tied players play one turn together. The mystery person is a friend of only one of them. The most-voted player takes the highest open place. Repeat for the players that are still tied.
- If a tiebreaker vote is also a tie, play again with a new mystery person.
- The player in first place is the champion.

## Store keys

| Key                          | Type | Content                                   |
| ---------------------------- | ---- | ----------------------------------------- |
| `room:{code}`                | JSON | Settings, players, turns, phase           |
| `friends:me`                 | JSON | Host friend list for player search        |
| `friends:player:{playerId}`  | JSON | Friend list and family list of one player |
| `room:{code}:votes:{turnId}` | Hash | `voterId → playerId`                      |
| `room:{code}:joins`          | Hash | `playerId → { name, profileUrl, at }`     |
| `room:{code}:photos`         | Hash | `playerId → photoUrl`                     |
| `room:{code}:claims`         | Hash | `playerId → deviceId`                     |

Only the admin writes `room:{code}`. Phones write only the votes hash, the joins hash and the claims hash. A phone claims a name when it joins or votes. The server rejects a join or a vote for a name that another phone claimed. "Bytt" releases the claim. The server rejects "Bytt" while a game is in progress. A phone that joins adds a field to the joins hash. The server merges the joins hash into the player list each time it loads the room, so a join and an admin action do not overwrite each other. When the admin removes a player, the server deletes the player from both. The scraper writes the photos hash when a friend list arrives, because players get their photos from the friend lists of others. So there are no write conflicts.

## Environment variables

| Name               | Where        | Value                               |
| ------------------ | ------------ | ----------------------------------- |
| `STORE_PATH`       | Server       | `/var/lib/who-do-you-know/store.db` |
| `MASTER_ADMIN_KEY` | Server       | `<secret key for /admin>`           |
| `APP_URL`          | Admin laptop | `https://example.com`               |
| `ROOM_ADMIN_KEY`   | Admin laptop | `<shown when you create a room>`    |

## Risks

- Scraping breaks the Facebook terms of service. Facebook can lock the admin account if the script runs too fast. The script waits a random 2–5 seconds between pages.
- Facebook changes its page layout often. The scraper selectors can break.
- Players with hidden friend lists need manual help.
