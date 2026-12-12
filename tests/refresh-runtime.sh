#!/bin/sh
# Exercise the worker and the serialized rpcd commit with in-memory fixtures.
set -eu
source_file=root/usr/share/rpcd/ucode/luci.vasle.uc
{
cat <<'UCODE'
let DATA_FILE = 'db', PRIVATE_TMP_DIR = 'tmp', files = {}, active = true;
let db = { subscriptions: [{ id: 'feed', url: 'fixture' }], selected_server: 'old',
	servers: [{ id: 'old', subscription_id: 'feed' }, { id: 'manual' }] };
let action = '', token = 'job', request = {args: {token}};
function loadData() { return json(sprintf('%J', db)); }
function status() { return { provider: 'direct' }; }
function saveJson(path, data) {
	if (path == DATA_FILE) db = data;
	else files[path] = data;
	return true;
}
function readJson(path, fallback) { return files[path] || fallback; }
function unlink(path) { delete files[path]; return true; }
function validId(id) { return !!id; }
function validSubscriptionUrl(url) { return !!url; }
function privateTempDirectoryReady() { return true; }
function cleanServer(s) { return s.id ? s : null; }
function identity(s) { return s.id; }
function transparentState() { return { state: active ? 'active' : 'inactive' }; }
function settings() { return { provider: active ? 'xray' : 'direct' }; }
function serviceRunning() { return active; }
function parseSubscriptionFeed(feed) { return {servers: [{id:'new'}]}; }
function shellquote(s) { return s; }
let commit, cancel;
function readCommand(cmd) { return sprintf('%J', commit(request)); }
function fetchSubscription() {
	if (action == 'cancel') cancel(request);
	if (action == 'edit') db.subscriptions[0].url = 'changed';
	return 'fixture';
}
UCODE
sed -n '/^function checkSelectionLoss(/,/^}/p; /^function replaceServers(/,/^function setFavorite(/{ /^function setFavorite(/!p; }' "$source_file"
cat <<'UCODE'
commit = commitRefresh;
cancel = cancelRefresh;
function run(mode) {
	action = mode;
	files[JOB_FILE] = { running:true, token, updated:time(), ids:['feed'], results:[] };
	let progress = dashboardStatus().refresh;
	assert(progress.completed == 0 && progress.total == 1 && length(keys(progress)) == 2);
	assert(refreshProgress({args:{token:''}}).token == token);
	assert(cancelRefresh({args:{token:'older'}}).error && currentJob().running);
	runRefresh(token);
	assert(!dashboardStatus().refresh);
	assert(!files['tmp/stage-job']);
	return refreshProgress(request);
}
assert(run('active').results[0].error);
assert(db.selected_server == 'old');
active = false;
assert(replaceServers({args:{subscription_id:'feed',servers:[{}]}}).error);
assert(length(db.servers)==2);
assert(run('cancel').cancelled);
assert(dashboardStatus().last_refresh.cancelled);
assert(!commitRefresh(request).result);
assert(run('edit').results[0].error);
assert(dashboardStatus().last_refresh.failed == 1);
assert(db.selected_server == 'old');
assert(run('ok').results[0].count == 1);
assert(dashboardStatus().last_refresh.failed == 0);
assert(!refreshProgress({args:{token:''}}).token);
files[JOB_FILE].updated = time() - 901;
assert(!dashboardStatus().last_refresh);
assert(db.servers[1].id == 'new');
assert(!commitRefresh(request).result);
print('Subscription refresh scenarios passed\n');
UCODE
} | "${UCODE:-ucode}" -
