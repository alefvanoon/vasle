#!/bin/sh
# Run from the repository root. Read release limits from the fourth argument.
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
limits=$(awk -v r="$release" -v m="$manager" '
  $1 == r && $2 == m {
    if (NF != 4 || $3 !~ /^[1-9][0-9]*$/ || $4 !~ /^[1-9][0-9]*$/) exit 1
    print $3, $4
    n++
  }
  END { if (n != 1) exit 1 }
' "$profiles") || { echo "Missing, duplicate or invalid limits for $release $manager" >&2; exit 1; }
storage=${limits% *}
memory=${limits#* }
manifest="vasle-manifest-$manager-$release.txt"
cat > "$manifest" <<EOF
version=$version
openwrt_release=$release
package_manager=$manager
package=$asset
sha256=$digest
min_free_kb=$storage
min_mem_kb=$memory
EOF
sha256sum "$manifest" > "$manifest.sha256"
