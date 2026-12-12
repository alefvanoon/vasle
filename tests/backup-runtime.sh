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
validator="$PWD/root/usr/share/vasle/check-backup.uc"
stage_archive() (
	cd "$work/staged"
	"${UCODE:-ucode}" -L "${UCODE_LIB:-/usr/lib/ucode}" "$validator" stage < "$work/input.gz"
)
mkdir "$work/staged"
stage_archive
cmp root/etc/config/vasle "$work/staged/vasle"
cmp root/etc/vasle/data.json "$work/staged/data.json"
mv "$work/staged" "$work/valid"
head -c 100 "$work/input.gz" > "$work/partial"
mv "$work/partial" "$work/input.gz"
reject truncated
tar -czf "$work/input.gz" -C root etc/config/vasle etc/vasle/data.json etc/config/vasle
reject duplicate
mkdir -p "$work/etc/vasle"
mkdir "$work/staged"
printf '{"subscriptions":[],"servers":[],"selected_server":"missing"}\n' > "$work/etc/vasle/data.json"
tar -czf "$work/input.gz" -C root etc/config/vasle -C "$work" etc/vasle/data.json
if stage_archive >/dev/null 2>&1; then echo 'accepted missing selection' >&2; exit 1; fi
rm "$work/etc/vasle/data.json"
ln -s /dev/null "$work/etc/vasle/data.json"
tar -czf "$work/input.gz" -C root etc/config/vasle -C "$work" etc/vasle/data.json
reject symlink
for prefix in / ../; do
	tar -czf "$work/input.gz" --transform="s|^|$prefix|" -C root etc/config/vasle etc/vasle/data.json
	reject "$prefix"
done
echo 'Backup path scenarios passed'
