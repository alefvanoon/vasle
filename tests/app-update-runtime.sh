#!/bin/sh
set -eu
worker="$PWD/root/usr/share/vasle/app-update.uc"
preferences="$PWD/backend/preferences.uc"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
sed -e "s|import { cursor } from 'uci';|function cursor() { return {get: (p,s,k) => getenv(k)}; }|" \
    -e "s|/tmp/vasle-tmp|state|g;s|info.uid != 0|info.uid != $(id -u)|" \
    -e "s|/usr/share/vasle/VERSION|VERSION|;s|/etc/openwrt_release|release|;s|/etc/vasle|.|" \
    -e "s|system('command -v apk >/dev/null') == 0|getenv('manager') == 'apk'|" \
    -e 's|curl -q|./fetch -q|;s|uci -q|./uci -q|g;s|/usr/libexec/vasle/network|./network|g' "$worker" >worker.uc
printf "DISTRIB_ID='OpenWrt'\nDISTRIB_RELEASE='25.12.6'\n" >release
echo 1.9.9 >VERSION
cat >fetch <<'SH'
#!/bin/sh
for url do :; done
[ "$url" = 'https://api.github.com/repos/alefvanoon/vasle/releases?per_page=30' ] && cp feed releases.json
SH
cat >installer <<'SH'
set -eu
[ "$VASLE_REPOSITORY" = alefvanoon/vasle ]
echo "$*" >called
exit "${fail_install:-0}"
SH
printf '%s\n' '#!/bin/sh' 'case "$3" in *.provider) echo direct;; *.enabled) echo 0;; esac' >uci
printf '%s\n' '#!/bin/sh' 'echo "$network"' >network
chmod +x fetch uci network
export manager=apk app_updates=manual app_prereleases=0 network=inactive
run() {
    "$UCODE" -L "$UCODE_LIB" worker.uc "$1"
}
expect() {
    grep -Eq "\"status\": *\"$1\"" state/app-update.json
    if [ -n "${2:-}" ]; then grep -Fq "$2" state/app-update.json; fi
}
entry() {
    manifest="vasle-manifest-$manager-25.12.6.txt"
    ext=apk
    if [ "$manager" = opkg ]; then ext=ipk; fi
    echo "{\"tag_name\":\"v$1\",\"draft\":${3:-false},\"prerelease\":$2,\"assets\":[
    {\"name\":\"$manifest\"},{\"name\":\"$manifest.${4:-sig}\"},{\"name\":\"vasle-usign.pub\"},
    {\"name\":\"vasle-apk.pem\"},{\"name\":\"luci-app-vasle_$1-openwrt-25.12.6_all.$ext\"}]}"
}
run scheduled-update
test ! -e releases.json
{
    echo '['
    entry 1.10.0 false
    echo ,
    entry 1.9.9 false
    echo ,
    entry 3.0.0 false true
    echo ,
    entry 4.0.0 false false missing
    echo ,
    entry '5.0.0;touch injected' false
    echo ,
    entry 2.0.0 true
    echo ']'
} >feed
run check-update
expect available 1.10.0
app_updates=check
app_prereleases=1
run scheduled-update
expect available 2.0.0
app_updates=install
network=active
run scheduled-update
expect deferred
test ! -e called
network=inactive
# Simulate a competing provider change holding the operation lock.
flock . "$UCODE" -L "$UCODE_LIB" worker.uc scheduled-update
expect deferred
test ! -e called
run scheduled-update
expect installed 2.0.0
grep -Fxq -- '--yes --online-update --version 2.0.0' called
test ! -e injected
rm called
manager=opkg
run update-online
expect unavailable
echo "[$(entry 1.9.8 false)]" >feed
run update-online
expect current
test ! -e called
echo "[$(entry 1.10.1 false)]" >feed
if fail_install=1 run update-online; then exit 1; fi
expect install_failed
rm called
echo malformed >feed
if run scheduled-update; then exit 1; fi
expect check_failed
test ! -e called

# Use the actual settings handler with a disposable UCI store and cron stub.
{
    cat <<'UCODE'
let db = { app_updates: 'manual', app_prereleases: '0' };
function cursor() {
    return {
        set: function(pkg, section, key, value) { db[key] = value; return true; },
        commit: () => true
    };
}
function settings() {
    return { app_updates: db.app_updates, app_prereleases: db.app_prereleases == '1' };
}
let calls = 0;
function reconcile(command) {
    assert(command == '/usr/libexec/vasle/reconcile-cron');
    return ++calls == 2 ? 1 : 0;
}
function privateTempDirectoryReady() { return false; }
UCODE
    sed -n '/^function setPackageUpdates(/,/^}/p' "$preferences" | sed 's/system(/reconcile(/g'
    cat <<'UCODE'
function savePolicy(mode, prereleases) {
    return setPackageUpdates({args: {mode, prereleases}});
}
assert(savePolicy('unexpected', false).error && savePolicy('install', '0').error && calls == 0);
assert(savePolicy('check', true).result && db.app_updates == 'check' && db.app_prereleases == '1');
assert(savePolicy('install', false).error && calls == 3);
assert(db.app_updates == 'check' && db.app_prereleases == '1');
assert(savePolicy('manual', false).result && db.app_updates == 'manual' && db.app_prereleases == '0');
print('Update schedule recovery passed\n');
UCODE
} >preferences.uc
"$UCODE" preferences.uc
