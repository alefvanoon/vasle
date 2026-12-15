const methods = {
	status: { call: dashboardStatus },
	getData: { call: function() { return publicData(loadData()); } },
	saveSubscription: { args: { id: '', name: '', url: '', enabled: true }, call: saveSubscription },
	deleteSubscription: { args: { id: 'id' }, call: deleteSubscription },
	refreshSubscription: { args: { id: 'id' }, call: refreshSubscription },
	refreshProgress: { args: { token: '' }, call: refreshProgress },
	cancelRefresh: { args: { token: '' }, call: cancelRefresh },
	commitRefresh: { args: { token: '' }, call: commitRefresh },
	refreshAll: { call: refreshAll },
	replaceServers: { args: { subscription_id: '', servers: [] }, call: replaceServers },
	setFavorite: { args: { id: '', favorite: true }, call: setFavorite },
	selectServer: { args: { id: 'id' }, call: selectServer },
	saveXrayOptions: { args: { options: {} }, call: saveXrayOptions },
	saveXrayRoutingRule: { args: { index: 0, rule: {} }, call: saveXrayRoutingRule },
	addManualServer: { args: { server: {} }, call: addManualServer },
	setProvider: { args: { provider: '' }, call: setProvider },
	serviceAction: { args: { action: '' }, call: serviceAction },
	setAutostart: { args: { enabled: true }, call: setAutostart },
	setProtection: { args: { strict_dns: false, kill_switch: false, monitor: false, fallback: '' }, call: setProtection },
	healthCheck: { call: healthCheck },
	setRouterProxy: { args: { enabled: true }, call: setRouterProxy },
	setPublicIp: { args: { enabled: true }, call: setPublicIp },
	setTunnelStats: { args: { enabled: false }, call: setTunnelStats },
	setPackageUpdates: { args: { mode: '', prereleases: false }, call: setPackageUpdates },
	packageChange: { args: { action: '' }, call: packageChange },
	setAutoUpdate: { args: { enabled: true, hours: 0 }, call: setAutoUpdate },
	testLatency: { args: { id: '' }, call: testLatency },
	diagnostics: { call: diagnostics },
	internetTest: { call: internetTest },
	logs: { call: logs },
	firefoxStatus: { call: firefoxStatus },
	firefoxLocations: { call: firefoxLocations },
	firefoxPower: { args: { on: true }, call: firefoxPower },
	firefoxSignIn: { args: { email: '', password: '' }, call: firefoxSignIn },
	firefoxSignInStatus: { args: { id: '' }, call: firefoxSignInStatus },
	firefoxSignInAnswer: { args: { id: '', value: '' }, call: firefoxSignInAnswer },
	firefoxSelectLocation: { args: { country: '' }, call: firefoxSelectLocation }
};

for (let name in [
	'setProvider', 'selectServer', 'serviceAction', 'setAutostart', 'setProtection',
	'healthCheck', 'setRouterProxy', 'saveXrayOptions', 'saveXrayRoutingRule',
	'firefoxPower', 'firefoxSelectLocation', 'saveSubscription', 'deleteSubscription',
	'replaceServers', 'setFavorite', 'addManualServer', 'testLatency', 'setAutoUpdate',
	'setPublicIp', 'setTunnelStats', 'setPackageUpdates', 'refreshAll', 'refreshSubscription', 'commitRefresh'
])
	methods[name].call = exclusiveOperation(methods[name].call);

if (global.ARGV?.[0] == 'refresh' && validId(global.ARGV[1]))
	runRefresh(global.ARGV[1]);

return { 'luci.vasle': methods };
