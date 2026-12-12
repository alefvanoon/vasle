function setFavorite(request) {
	let id = request.args?.id, favorite = request.args?.favorite;
	if (!validId(id) || type(favorite) != 'bool')
		return { error: 'Invalid favorite setting' };
	let data = loadData(), found = false;
	for (let server in data.servers)
		if (server.id == id) { server.favorite = favorite; found = true; }
	if (!found)
		return { error: 'Server not found' };
	return saveJson(DATA_FILE, data) ? { result: true } : { error: 'Could not save server list' };
}

function selectServer(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid server ID' };
	let data = loadData(), server = null;
	for (let item in data.servers)
		if (item.id == id) server = item;
	if (!server || !validServer(server))
		return { error: 'Server not found or invalid' };
	if (settings().provider == 'firefox')
		return { error: 'Disconnect Firefox VPN before selecting an Xray server' };
	let outbound = outboundFor(server);
	if (outbound.error)
		return outbound;
	let selection = data.selected_server == id ? null : { data, id };
	return applyOutbound(outbound, data, selection);
}

function addManualServer(request) {
	let server = cleanServer(request.args?.server);
	if (server == null)
		return { error: 'Manual server profile is invalid' };
	let data = loadData(), found = false;
	for (let sub in data.subscriptions)
		if (sub.id == 'manual') found = true;
	if (!found)
		push(data.subscriptions, { id: 'manual', name: 'Manual servers', url: null, enabled: true, updated_at: time() });
	for (let existing in data.servers)
		if (existing.id == server.id)
			return { error: 'This server is already in the list' };
	server.subscription_id = 'manual';
	server.updated_at = time();
	server.availability = 'unknown';
	server.latency = null;
	push(data.servers, server);
	if (!data.selected_server) data.selected_server = server.id;
	return saveJson(DATA_FILE, data) ? { result: true } : { error: 'Could not save manual server' };
}
