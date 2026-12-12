function firefoxStatus() {
	if (!armanAvailable())
		return { available: false, error: 'Optional Arman VPN core is not installed' };
	let result = armanRequest('GET', '/api/status');
	if (result.error)
		return { available: true, running: serviceRunning('arman-vpn'), error: result.error };
	let accountResult = armanRequest('GET', '/api/accounts');
	let accounts = accountResult.accounts || (type(accountResult) == 'array' ? accountResult : []);
	let safeAccounts = [];
	for (let account in accounts)
		push(safeAccounts, { email: account.email || '', status: account.status || '', reason: account.reason || '' });
	return {
		available: true,
		running: serviceRunning('arman-vpn'),
		accounts: safeAccounts,
		signed_in: length(safeAccounts) > 0,
		phase: result.state?.phase || 'unknown',
		message: result.state?.message || '',
		country: result.proxy?.country_name || '',
		city: result.proxy?.city_name || '',
		last_test: result.last_test || null
	};
}

function firefoxLocations() {
	let result = armanRequest('GET', '/api/locations');
	return result.error ? result : { locations: result };
}

function firefoxPower(request) {
	let on = request.args?.on;
	if (type(on) != 'bool')
		return { error: 'Invalid Firefox VPN power value' };
	return armanRequest('POST', '/api/power', { on });
}

function firefoxSignIn(request) {
	let email = request.args?.email, password = request.args?.password;
	if (type(email) != 'string' || length(email) > 254 || !match(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/) || type(password) != 'string' || length(password) < 1 || length(password) > 1024)
		return { error: 'Enter a valid Firefox Account email and password' };
	return armanRequest('POST', '/api/signin', { email, password });
}

function firefoxSignInStatus(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid sign-in session ID' };
	return armanRequest('GET', `/api/signin/${id}`);
}

function firefoxSignInAnswer(request) {
	let id = request.args?.id, value = request.args?.value;
	if (!validId(id) || type(value) != 'string' || length(value) > 4096)
		return { error: 'Invalid sign-in response' };
	return armanRequest('POST', `/api/signin/${id}`, { value });
}

function firefoxSelectLocation(request) {
	let country = request.args?.country;
	if (country != '' && country != 'fastest' && !match(country, /^[A-Z]{2}$/))
		return { error: 'Select a valid Firefox VPN location' };
	return armanRequest('POST', '/api/location', { country });
}
