#!/bin/sh
set -eu

main() {
  cd /opt/who-do-you-know
  as() { runuser -u who-do-you-know -- "$@"; }
  as git fetch -q origin main
  if [ -f .next/BUILD_ID ] && [ "$(as git rev-parse HEAD)" = "$(as git rev-parse origin/main)" ]; then exit 0; fi
  as git reset -q --hard origin/main
  as env CI=true pnpm install --frozen-lockfile
  as nice pnpm build
  cp deploy/who-do-you-know.service deploy/who-do-you-know-deploy.service deploy/who-do-you-know-deploy.timer /etc/systemd/system/
  systemctl daemon-reload
  systemctl restart who-do-you-know
  exit 0
}

main
