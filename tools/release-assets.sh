#!/bin/sh
# Run from the repository root. Read verified device profiles from the fourth argument.
set -eu
release=$1
package=$2
output=$3
profiles=$(realpath "$4")
version=$(cat VERSION)
case "$package" in
	*.apk) manager=apk; format=apk ;;
	*.ipk) manager=opkg; format=ipk ;;
	*) exit 1 ;;
esac
asset="luci-app-vasle_${version}-openwrt-${release}_all.$format"
cp "$package" "$output/$asset"
cd "$output"
sha256sum "$asset" > "$asset.sha256"
digest=$(cut -d ' ' -f1 "$asset.sha256")
while read -r series target arch storage memory extra || [ -n "$series" ]; do
	case "$series" in ''|'#'*) continue ;; esac
	[ "$series" = "$release" ] || continue
	[ -z "$extra" ] || exit 1
	printf '%s\n' "$target" | grep -Eq '^[A-Za-z0-9._+-]+/[A-Za-z0-9._+-]+$'
	printf '%s\n' "$arch" | grep -Eq '^[A-Za-z0-9._+-]+$'
	for limit in "$storage" "$memory"; do
		printf '%s\n' "$limit" | grep -Eq '^[1-9][0-9]*$'
	done
	slug=$(printf '%s' "$target" | tr / _)
	manifest="vasle-manifest-$manager-$release-$slug-$arch.txt"
	[ ! -e "$manifest" ] || exit 1
	cat > "$manifest" <<EOF
version=$version
openwrt_release=$release
target=$target
package_manager=$manager
architecture=$arch
package=$asset
sha256=$digest
min_free_kb=$storage
min_mem_kb=$memory
EOF
	sha256sum "$manifest" > "$manifest.sha256"
done < "$profiles"
