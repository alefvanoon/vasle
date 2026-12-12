#!/bin/sh
set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
{
	echo 'import { open } from "fs";'
	sed -n '/^function exclusiveOperation(/,/^}/p' root/usr/share/rpcd/ucode/luci.vasle.uc | sed "s|'/etc/vasle'|'.'|"
	cat <<'UCODE'
let calls = 0;
let update = exclusiveOperation(function(req) { calls++; return req; });
let competing = open('.', 're');
assert(competing.lock('xn'));
assert(update({}).code == 'busy' && calls == 0);
competing.close();
let interrupted = exclusiveOperation(function() { die('fixture'); });
assert(interrupted({}).code == 'interrupted');
assert(update({result:true}).result && calls == 1);
print('Exclusive operation scenarios passed\n');
UCODE
} > "$work/operation.uc"
cd "$work"
"${UCODE:-ucode}" -L "${UCODE_LIB:-/usr/lib/ucode}" operation.uc
