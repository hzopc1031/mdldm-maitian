#!/bin/sh
# Launched as a dedicated Mac user agent. No interactive login or agent forwarding.
set -eu
dir="$HOME/Library/Application Support/MaitianViewer"
: "${MAITIAN_VIEW_SSH_HOST:?missing SSH host}"
case "$MAITIAN_VIEW_SSH_HOST" in ''|-*|*[!a-zA-Z0-9.-]*) echo "Invalid hostname" >&2; exit 1;; esac
test -f "$dir/tunnel-key"
exec /usr/bin/ssh -F /dev/null -NT -o BatchMode=yes -o ForwardAgent=no \
  -o ForwardX11=no -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
  -o ConnectTimeout=10 -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=20 -o ServerAliveCountMax=3 \
  -i "$dir/tunnel-key" -R 127.0.0.1:19796:127.0.0.1:18796 \
  "maitian-view@${MAITIAN_VIEW_SSH_HOST}"
