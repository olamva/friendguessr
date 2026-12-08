# Parallel work

Treat a task as done only when its changes are in a pull request and merged into `main`.
Settle the thread and clean up immediately after the merge.
If a required step is blocked, report the current status and the blocker. Do not report the task as done.

Use one branch and one worktree for each task.
Start each task in a new T3 thread and its worktree.
Import the `Setup Worktree` action from `t3.json` in T3 project settings once.
Let T3 run the action for new worktrees. It updates the new branch to `origin/main` and installs dependencies before the agent starts.
Use the branch that T3 creates for the worktree. Rename it with `git branch -m` when needed. Do not create a second branch.
Create a new branch from the current `origin/main` only in a detached checkout.
Keep edits in the task worktree. Do not change another task's branch or worktree.
Coordinate changes to shared state with concurrent agents. Worktrees do not isolate this state:

- the main checkout at `/Users/olavassbotn/Developer/friendguessr` and its `.git` directory, including the stash
- the dev server port `3000`. Start a second dev server with `PORT=<free port> pnpm dev`
- the Facebook session in `.fb-profile/` and the friend lists in `.fb-cache/`. They exist only in the main checkout. Run `pnpm scrape` only from the main checkout. Never pass `--force` without user approval, because Facebook can lock the account
- GitHub settings and variables

## Pull requests

Create a pull request into `main` for each completed task. Do not merge a stack of pull requests.
Explain the change and report validation in the pull request description.
Run `pnpm format` before each commit. `pnpm test` fails on unformatted files.
Run relevant local checks before pushing. Use `pnpm test`, `pnpm typecheck`, and `pnpm build` when applicable.
Review the final diff. Resolve review feedback within the task scope.
Resolve each review thread with `pull_request_respond`. Unresolved threads block auto-merge.
Fetch `origin/main` before you push. Merge it into the task branch if the branch is behind.
Load `pull_request_create`, `pull_request_merge`, `pull_request_respond` and `watch_pull_request` with one ToolSearch call.
After you push, open the PR with `pull_request_create`. It links the PR to the thread.
Then call `pull_request_merge` with `auto` true, method `merge`, and `expectedHeadSha` set to the pushed head.
Do not wait for user review before you merge a PR without visual changes.
Call `watch_pull_request` with `until` merged, and end the turn. T3 wakes the thread when a check fails, a comment arrives, or the PR merges.
Run `gh pr view --json state,mergeStateStatus` when a check fails.
If a check fails, fix the failure and push the correction. Auto-merge stays enabled for the new head commit.
If the state is `DIRTY`, merge `origin/main` into the task branch, resolve conflicts, and push.
Do not force-push, bypass branch protection, or merge with blocked checks. Do not use `gh pr merge --admin`.

## Visual review

Require explicit visual approval for changes beyond a minor correction.
Require approval for noticeable layout, navigation, typography, color, component styling, or responsive changes.
Treat an isolated correction that preserves the existing design as minor.
Require approval when the classification is unclear.
Use T3 preview tools first for web UI review and screenshots when they are available.
Call `mcp__t3_code__preview_snapshot` with `save: true`.
Embed each returned `screenshotPath` in the review message.
Copy other images to `~/.t3/userdata/attachments` before you embed them. T3 does not show images from `/tmp`.
For required review, capture the changed UI in the running app. Include the before and after states.
Show the screenshots to the user and ask for approval after the change is complete.
Do not call `pull_request_merge` before the user approves the reviewed change. Then call it with `auto` true and method `merge`, and call `watch_pull_request` with `until` merged.
Record the approval in the PR description. Treat a missing required approval as a blocker.
Request renewed approval if later changes materially alter the reviewed appearance.

## Deployment and cleanup

Production runs at `https://venneguessr.ola-vassbotn.no` on the Oracle VM `minecraft` (`ssh ubuntu@82.70.43.201`). A timer on the VM deploys each new commit on `main` within about 3 minutes. Do not wait for the deployment. Start cleanup as soon as the PR state is `MERGED`.
The VM setup is in `deploy/`. See the README. A deploy restarts the app, and the game state stays in the SQLite file `/var/lib/who-do-you-know/store.db`.
Let GitHub delete the merged remote branch. Preserve thread history.
Stop every dev server and preview process that you started before the final response.
Create each temporary checkout, such as a visual review "before" state, with `git worktree add --detach` under `/tmp`.
Remove a temporary checkout with `git worktree remove <path>` after checking for local files.
When T3 reports that the PR merged, run `pnpm worktree:cleanup . <pr-number> --branch-only --apply` in the task worktree. The watch ends with the merge.
This verifies the merged PR, detaches the checkout, and deletes the local task branch.
Keep the active T3 worktree and thread. Remove the worktree only after T3 stops.
Run `pnpm worktree:cleanup <path> <pr-number> --apply` from another checkout to remove an idle worktree.
Report cleanup in the final response only when you ran it, or when it failed or is blocked.
Never force worktree removal. Preserve uncommitted files, ignored files that are not build output, and commits that are absent from `origin/main`.
