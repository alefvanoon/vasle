#!/bin/sh
# Run on the maintainer's machine. Never print private key material.
set -eu
umask 077
dir="${XDG_CONFIG_HOME:-$HOME/.config}/vasle/release"
repo=alefvanoon/vasle
case "${1:-}" in
generate)
	command -v openssl >/dev/null
	command -v usign >/dev/null
	mkdir -p "$(dirname "$dir")"
	if ! mkdir "$dir"; then
		echo "Cannot create $dir. Existing keys will not be overwritten." >&2
		exit 1
	fi
	usign -G -s "$dir/usign.key" -p "$dir/vasle-usign.pub" -c 'Vasle release'
	openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out "$dir/apk.key" 2>/dev/null
	openssl pkey -in "$dir/apk.key" -pubout -out "$dir/vasle-apk.pem"
	echo "Back up $dir securely. Public key checksums:"
	sha256sum "$dir/vasle-usign.pub" "$dir/vasle-apk.pem"
	;;
upload)
	cmp "$dir/vasle-usign.pub" package/keys/vasle-usign.pub
	cmp "$dir/vasle-apk.pem" package/keys/vasle-apk.pub
	cd "$dir"
	test -s usign.key && test -s apk.key && test -s vasle-usign.pub || exit 1
	gh auth status --hostname github.com >/dev/null
	gh api "repos/$repo/environments/release" --silent
	gh secret set VASLE_USIGN_PRIVATE_KEY --repo "$repo" --env release <usign.key
	gh secret set VASLE_APK_PRIVATE_KEY --repo "$repo" --env release <apk.key
	gh variable set VASLE_DRAFT_RELEASE_ENABLED --repo "$repo" --body true
	;;
*) echo 'Usage: sh tools/release-keys.sh generate|upload' >&2; exit 1 ;;
esac
