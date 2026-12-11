#!/bin/sh
set -eu
# Linux flock releases the lock if the publisher is interrupted.
dir=${PREVIEW_ROOT:-.preview}
mkdir -p -m 700 "$dir"
exec flock --close "$dir" node --import tsx scripts/preview/publish.mjs
