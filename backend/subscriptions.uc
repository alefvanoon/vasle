function saveSubscription(request) {
	let args = request.args || {};
	let name = trim(args.name || '');
	let id = args.id || '';
	let url = trim(args.url || '');
	if (!validName(name, 80))
		return { error: 'Subscription name is required and must be under 80 characters' };
	if (length(url) && !validSubscriptionUrl(url))
		return { error: 'Subscription URL must use HTTPS and a valid host' };
	let data = loadData(), found = false;
	if (id && !validId(id))
		return { error: 'Invalid subscription ID' };
	if (!id)
		id = `sub-${time()}-${length(data.subscriptions) + 1}`;
	for (let sub in data.subscriptions) {
		if (sub.id != id)
			continue;
		sub.name = name;
		if (length(url))
			sub.url = url;
		sub.enabled = args.enabled !== false;
		found = true;
	}
	if (!found) {
		push(data.subscriptions, { id, name, url: length(url) ? url : null, enabled: args.enabled !== false, updated_at: 0 });
	}
	if (!saveJson(DATA_FILE, data))
		return { error: 'Could not save subscription data' };
	return { result: true, id };
}

function deleteSubscription(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid subscription ID' };
	if (id == 'manual')
		return { error: 'The manual server group cannot be deleted' };
	let data = loadData();
	let selectedRemoved = false;
	for (let server in data.servers)
		if (server.id == data.selected_server && server.subscription_id == id)
			selectedRemoved = true;
	if (selectedRemoved) {
		let guard = checkSelectionLoss();
		if (guard.error)
			return guard;
	}
	data.subscriptions = filter(data.subscriptions, sub => sub.id != id);
	data.servers = filter(data.servers, server => server.subscription_id != id);
	if (data.selected_server && !length(filter(data.servers, server => server.id == data.selected_server)))
		data.selected_server = null;
	return saveJson(DATA_FILE, data) ? { result: true } : { error: 'Could not save subscription data' };
}

function replaceServers(request) {
	let args = request.args || {};
	let id = args.subscription_id;
	if (!validId(id) || type(args.servers) != 'array' || length(args.servers) > 2000)
		return { error: 'Invalid subscription server list' };
	let data = loadData(), found = false;
	for (let sub in data.subscriptions)
		if (sub.id == id) { sub.updated_at = time(); found = true; }
	if (!found)
		return { error: 'Subscription not found' };
	let prior = {}, priorIdentity = {};
	let otherIds = {};
	for (let server in data.servers)
		if (server.subscription_id == id)
			{ prior[server.id] = server; priorIdentity[identity(server)] = server; }
		else
			otherIds[server.id] = true;
	let kept = filter(data.servers, server => server.subscription_id != id);
	let seen = {}, seenIdentity = {}, accepted = 0;
	for (let input in args.servers) {
		let server = cleanServer(input);
		if (server == null)
			continue;
		let key = identity(server), previous = priorIdentity[key];
		if (previous) server.id = previous.id;
		else if (exists(prior, server.id) && server.id == data.selected_server)
			return { error: 'Selected server identity changed. Choose a different server before replacing it.' };
		if (exists(seen, server.id) || exists(otherIds, server.id) || exists(seenIdentity, key))
			continue;
		seen[server.id] = true;
		seenIdentity[key] = true;
		server.subscription_id = id;
		server.favorite = !!(previous || prior[server.id])?.favorite;
		server.latency = (previous || prior[server.id])?.latency ?? null;
		server.availability = (previous || prior[server.id])?.availability || 'unknown';
		push(kept, server);
		accepted++;
	}
	if (!accepted)
		return { error: 'No valid servers were supplied; the previous list was kept' };
	data.servers = kept;
	let selectionRetained = !!data.selected_server && length(filter(data.servers, server => server.id == data.selected_server));
	if (!selectionRetained)
		data.selected_server = data.servers[0].id;
	if (!selectionRetained) {
		let guard = checkSelectionLoss();
		if (guard.error)
			return guard;
	}
	return saveJson(DATA_FILE, data) ? { result: true, count: accepted } : { error: 'Could not save server list' };
}

const JOB_FILE = PRIVATE_TMP_DIR + '/refresh.json';

function currentJob() {
	if (!privateTempDirectoryReady()) return {};
	let job = readJson(JOB_FILE, {});
	if (job.running && time() - job.updated > 90)
		return { error: 'Subscription worker timed out' };
	return job;
}

function dashboardStatus() {
	let result = status();
	let job = currentJob();
	if (job.running)
		result.refresh = { completed: length(job.results), total: length(job.ids) };
	else if (job.token && length(job.ids) && time() >= job.updated && time() - job.updated <= 900)
		result.last_refresh = {
			completed: length(job.results), total: length(job.ids),
			failed: length(filter(job.results, item => !!item.error)),
			cancelled: !!job.cancelled
		};
	return result;
}

function startRefresh(id) {
	if (!privateTempDirectoryReady()) return { error: 'Private storage unavailable' };
	if (currentJob().running) return { error: 'A subscription update is already running' };
	let ids = [];
	for (let sub in loadData().subscriptions)
		if ((id ? sub.id == id : sub.enabled !== false) && validSubscriptionUrl(sub.url))
			push(ids, sub.id);
	if (id && !length(ids)) return { error: 'Subscription URL is missing or invalid' };
	let token = trim(readfile('/proc/sys/kernel/random/uuid') || '');
	let job = { token, ids, results: [], running: !!length(ids), updated: time(), single: !!id };
	if (!validId(token) || !saveJson(JOB_FILE, job)) return { error: 'Cannot create update job' };
	if (job.running && system(`/usr/bin/ucode /usr/share/rpcd/ucode/luci.vasle.uc refresh ${shellquote(token)} </dev/null >/dev/null 2>&1 &`) != 0) {
		unlink(JOB_FILE);
		return { error: 'Cannot launch subscription worker' };
	}
	return { token };
}

function refreshSubscription(request) {
	let id = request.args?.id;
	return validId(id) ? startRefresh(id) : { error: 'Invalid subscription ID' };
}

function refreshAll() {
	return startRefresh(null);
}

function refreshProgress(request) {
	let job = currentJob();
	if (job.error) return job;
	// Only write-authorized callers can resume polling the active job.
	if (request.args?.token === '')
		return { token: job.running ? job.token : '', running: !!job.running, total: length(job.ids || []), results: job.results || [] };
	if (!job.token || job.token != request.args?.token) return { error: 'Update expired or superseded' };
	return { running: job.running, cancelled: !!job.cancelled, results: job.results, total: length(job.ids) };
}

function cancelRefresh(request) {
	let job = currentJob();
	if (!job.token || job.token != request.args?.token || !job.running)
		return { error: 'No matching update in progress' };
	job.running = false;
	job.cancelled = true;
	job.updated = time();
	return saveJson(JOB_FILE, job) ? { result: true } : { error: 'Cannot cancel update' };
}

// Only rpcd writes the live database. The worker passes a private staging
// file back through local ubus. This method has no LuCI ACL grant.
function commitRefresh(request) {
	let job = currentJob(), token = request.args?.token;
	if (!job.running || token != job.token) return { error: 'Expired update' };
	let path = PRIVATE_TMP_DIR + '/stage-' + token;
	let stage = readJson(path, {});
	unlink(path);
	let id = job.ids[length(job.results)];
	if (stage.id != id) return { error: 'Unexpected update' };
	let result = { id, error: 'Subscription changed during update' };
	for (let sub in loadData().subscriptions) {
		if (sub.id != id || sub.url != stage.url || (!job.single && sub.enabled === false)) continue;
		if (stage.error) result = { id, error: stage.error };
		else {
			let saved = replaceServers({ args: { subscription_id: id, servers: stage.servers } });
			result = saved.error ? { id, error: saved.error } :
				{ id, count: saved.count, duplicates: stage.duplicates, invalid: stage.invalid };
		}
		break;
	}
	push(job.results, result);
	job.running = length(job.results) < length(job.ids);
	job.updated = time();
	return { result: saveJson(JOB_FILE, job) };
}

function runRefresh(token) {
	while (true) {
		let job = currentJob();
		if (!job.running || job.token != token) return;
		let id = job.ids[length(job.results)], stage = { id };
		for (let sub in loadData().subscriptions) {
			if (sub.id != id || !validSubscriptionUrl(sub.url)) continue;
			let feed = fetchSubscription(sub.url, 20);
			stage = length(feed) ? parseSubscriptionFeed(feed) : { error: 'Download failed or feed was empty' };
			stage.id = id;
			stage.url = sub.url;
			break;
		}
		let latest = currentJob();
		if (!latest.running || latest.token != token) return;
		let path = PRIVATE_TMP_DIR + '/stage-' + token;
		if (!saveJson(path, stage)) return;
		let payload = shellquote(sprintf('%J', { token }));
		let reply = readCommand(`/usr/bin/ubus call luci.vasle commitRefresh ${payload}`);
		unlink(path);
		if (!reply || !json(reply)?.result) return;
	}
}
