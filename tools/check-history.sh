#!/bin/sh
# Check path metadata only. Never print private names or read archived payloads.
set -eu
[ "$(git rev-parse --is-shallow-repository)" = false ] || {
	echo 'Full history is required for the release check.' >&2
	exit 1
}
blocked=$(git log --all --full-history -1 --format=%H -- \
	':(glob,icase)**/backups/**' ':(glob,icase)**/local-private/**' \
	':(glob,icase)**/dist/**' ':(glob,icase)**/*.ipk' ':(glob,icase)**/*.apk' \
	':(glob,icase)**/*.tar.gz' ':(glob,icase)**/*.key' ':(glob,icase)**/*.pem')
if [ -n "$blocked" ]; then
	echo 'Release blocked. A restricted path exists in reachable history.' >&2
	exit 1
fi
