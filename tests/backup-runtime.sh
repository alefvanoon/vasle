#!/bin/sh
set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
check_archive() {
	"${UCODE:-ucode}" -L "${UCODE_LIB:-/usr/lib/ucode}" root/usr/share/vasle/check-backup.uc < "$work/input.gz"
}
reject() {
	if check_archive >/dev/null 2>&1; then
		echo "unexpectedly accepted $1" >&2
		exit 1
	fi
}
tar -czf "$work/input.gz" -C root etc/config/vasle etc/vasle/data.json
check_archive
head -c 100 "$work/input.gz" > "$work/partial"
mv "$work/partial" "$work/input.gz"
reject truncated
tar -czf "$work/input.gz" -C root etc/config/vasle etc/vasle/data.json etc/config/vasle
reject duplicate
mkdir -p "$work/etc/vasle"
ln -s /dev/null "$work/etc/vasle/data.json"
tar -czf "$work/input.gz" -C root etc/config/vasle -C "$work" etc/vasle/data.json
reject symlink
for prefix in / ../; do
	tar -czf "$work/input.gz" --transform="s|^|$prefix|" -C root etc/config/vasle etc/vasle/data.json
	reject "$prefix"
done
echo 'Backup path scenarios passed'
