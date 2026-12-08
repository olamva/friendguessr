# Parallel work

A task is done only when its pull request is merged into `main`. Then settle the thread and clean up.
If a required step is blocked, report the status and the blocker. Do not report the task as done.

Use one T3 thread, one worktree and one branch for each task.
Use the branch that T3 creates for the worktree. Rename it with `git branch -m` when needed. Do not create a second branch.
Keep edits in the task worktree. Do not change another task's branch or worktree.
Worktrees do not isolate this shared state. Coordinate changes to it with concurrent agents:

- the main checkout and its `.git` directory, including the stash
- the dev server port `3000`. Start a second dev server with `PORT=<free port> pnpm dev`
- the Facebook session in `.fb-profile/` and the friend lists in `.fb-cache/`. They exist only in the main checkout. Run `pnpm scrape` only from the main checkout. Never pass `--force` without user approval, because Facebook can lock the account
- GitHub settings and variables

## Pull requests

Open one pull request into `main` for each task. Do not merge a stack of pull requests.
Explain the change and report validation in the description.
Run `pnpm format` before each commit. `pnpm test` fails on unformatted files.
Run `pnpm test`, `pnpm typecheck` and `pnpm build` before you push, when applicable.
Fetch `origin/main` before you push. Merge it into the task branch if the branch is behind.
Open the PR with `pull_request_create`.
Then call `pull_request_merge` with `auto` true, method `merge`, and `expectedHeadSha` set to the pushed head.
Merge a PR without visual changes without user review.
Call `watch_pull_request` with `until` merged, and end the turn. T3 wakes the thread on a failed check, a comment or the merge.
If a check fails, fix it and push. Auto-merge stays enabled for the new head.
If `gh pr view --json mergeStateStatus` shows `DIRTY`, merge `origin/main`, resolve the conflicts, and push.
Resolve each review thread with `pull_request_respond`. Unresolved threads block auto-merge.
Do not force-push, bypass branch protection, or use `gh pr merge --admin`.

## Visual review

Get explicit user approval for each visual change, such as layout, navigation, typography, color, component styling or responsive behavior.
An isolated correction that keeps the existing design does not need approval. If you are not sure, ask for approval.
Capture the before and after states in the running app with `preview_snapshot` and `save: true`. Embed each `screenshotPath` in the review message.
Copy other images to `~/.t3/userdata/attachments` before you embed them. T3 does not show images from `/tmp`.
Call `pull_request_merge` only after the user approves. Record the approval in the PR description.
Ask for approval again if later changes alter the reviewed appearance.

## Deployment and cleanup

Production runs at `https://venneguessr.ola-vassbotn.no` on the Oracle VM `minecraft` (`ssh ubuntu@venneguessr.ola-vassbotn.no`). A timer on the VM deploys each new commit on `main` within about 3 minutes. Do not wait for the deployment. Start cleanup as soon as the PR state is `MERGED`.
The VM setup is in `deploy/`. Caddy serves the domain. Its site block is in `cloud-init.yaml` of the `minecraft-server` repository. A deploy restarts the app and keeps the game state in the SQLite file `/var/lib/who-do-you-know/store.db`.
Let GitHub delete the merged remote branch. Preserve thread history.
Stop each dev server and preview process that you started before the final response.
Create each temporary checkout, such as a visual review "before" state, with `git worktree add --detach` under `/tmp`. Check it for local files, then remove it with `git worktree remove <path>`.
After the merge, run `pnpm worktree:cleanup . <pr-number> --branch-only --apply` in the task worktree. It detaches the checkout and deletes the local task branch.
Keep the active T3 worktree. To remove an idle worktree, run `pnpm worktree:cleanup <path> <pr-number> --apply` from another checkout.
Never force worktree removal. Preserve uncommitted files, ignored files that are not build output, and commits that are not on `origin/main`.
