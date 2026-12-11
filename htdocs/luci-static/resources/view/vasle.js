'use strict';
'require view';
'require rpc';
'require ui';
'require poll';
'require vasle.profile as profile';

var call = function(method, params) {
	return rpc.declare({ object: 'luci.vasle', method: method, params: params || [], expect: {} });
};

var api = {
	status: call('status'), data: call('getData'), diagnostics: call('diagnostics'), logs: call('logs'),
	saveSubscription: call('saveSubscription', [ 'id', 'name', 'url', 'enabled' ]),
	deleteSubscription: call('deleteSubscription', [ 'id' ]),
	refreshSubscription: call('refreshSubscription', [ 'id' ]),
	refreshAll: call('refreshAll'),
	replaceServers: call('replaceServers', [ 'subscription_id', 'servers' ]),
	addManualServer: call('addManualServer', [ 'server' ]),
	setFavorite: call('setFavorite', [ 'id', 'favorite' ]),
	selectServer: call('selectServer', [ 'id' ]),
	saveXrayOptions: call('saveXrayOptions', [ 'options' ]),
	saveXrayRoutingRule: call('saveXrayRoutingRule', [ 'index', 'rule' ]),
	setProvider: call('setProvider', [ 'provider' ]),
	serviceAction: call('serviceAction', [ 'action' ]),
	setAutostart: call('setAutostart', [ 'enabled' ]),
	setRouterProxy: call('setRouterProxy', [ 'enabled' ]),
	setPublicIp: call('setPublicIp', [ 'enabled' ]),
	setAutoUpdate: call('setAutoUpdate', [ 'enabled', 'hours' ]),
	internetTest: call('internetTest'),
	testLatency: call('testLatency', [ 'id' ]),
	clearLogs: call('clearLogs'),
	firefoxStatus: call('firefoxStatus'),
	firefoxLocations: call('firefoxLocations'),
	firefoxPower: call('firefoxPower', [ 'on' ]),
	firefoxSignIn: call('firefoxSignIn', [ 'email', 'password' ]),
	firefoxSignInStatus: call('firefoxSignInStatus', [ 'id' ]),
	firefoxSignInAnswer: call('firefoxSignInAnswer', [ 'id', 'value' ]),
	firefoxSelectLocation: call('firefoxSelectLocation', [ 'country' ])
};

function node(tag, attrs, children) {
	return E(tag, attrs || {}, children || []);
}

function text(tag, value, cls) {
	return node(tag, cls ? { 'class': cls } : {}, [ value == null ? '' : String(value) ]);
}

function button(label, fn, cls, attrs) {
	return node('button', Object.assign({ 'class': 'cbi-button ' + (cls || ''), click: fn, type: 'button' }, attrs || {}), [ label ]);
}

function input(placeholder, value, type, attrs) {
	return node('input', Object.assign({ 'class': 'vpn-input', placeholder: placeholder, value: value || '', type: type || 'text' }, attrs || {}));
}

function select(options, value, attrs) {
	return node('select', Object.assign({ 'class': 'vpn-input', 'aria-label': 'Select value' }, attrs || {}), options.map(function(option) {
		var optionAttrs = { value: option[0] };
		if (option[0] == value)
			optionAttrs.selected = true;
		return node('option', optionAttrs, [ option[1] ]);
	}));
}

function field(label, control) {
	return node('label', { 'class': 'vpn-field' }, [ text('span', label), control ]);
}

function card(title, body, extra) {
	return node('section', { 'class': 'vpn-card' }, [
		node('div', { 'class': 'vpn-card-head' }, [ text('h3', title), extra || '' ]),
		node('div', { 'class': 'vpn-card-body' }, body || [])
	]);
}

function routingValue(value) {
	if (Array.isArray(value))
		return value.map(function(item) { return typeof item == 'string' ? item : JSON.stringify(item); }).join(', ');
	return typeof value == 'string' ? value : JSON.stringify(value);
}

function activeRoutingRule(rule, index, action, editor) {
	var target = rule.outboundTag || (rule.balancerTag ? 'balancer: ' + rule.balancerTag : 'no outbound target');
	var fields = [
		[ 'Domains', rule.domain ], [ 'IP ranges', rule.ip ], [ 'Ports', rule.port ],
		[ 'Network', rule.network ], [ 'Protocols', rule.protocol ],
		[ 'Inbound', rule.inboundTag ], [ 'Source', rule.source ],
		[ 'Users', rule.user ], [ 'Attributes', rule.attrs ]
	].filter(function(entry) { return entry[1] != null && routingValue(entry[1]) != ''; });

	return node('section', { 'class': 'vpn-active-rule' }, [
		node('div', { 'class': 'vpn-active-rule-head' }, [
			node('strong', {}, [ 'Rule ' + (index + 1), rule.protected ? ' · Protected' : '' ]),
			node('div', { 'class': 'vpn-active-rule-tools' }, [ text('span', '→ ' + target, 'vpn-active-rule-target'), action || '' ])
		]),
		fields.length ? node('div', { 'class': 'vpn-active-rule-matches' }, fields.map(function(entry) {
			return text('span', entry[0] + ': ' + routingValue(entry[1]), 'vpn-active-rule-match');
		})) : text('p', 'Matches all traffic', 'vpn-muted'),
		editor || ''
	]);
}

function notify(message, type) {
	ui.addNotification(null, text('p', message), type || 'info');
}

function rpcError(result) {
	return result && result.error ? result.error : null;
}

function validSubscriptionId(id) {
	return typeof id == 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
}

function newSubscriptionId() {
	return 'sub-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

return view.extend({
	load: function() {
		return Promise.all([
			api.status().catch(function() { return {}; }),
			api.data().catch(function() { return { subscriptions: [], servers: [] }; }),
			api.firefoxStatus().catch(function() { return { available: false }; }),
			api.firefoxLocations().catch(function() { return { locations: [] }; })
		]);
	},

	render: function(values) {
		if (!document.querySelector('link[data-vasle-style]')) {
			var style = E('link', { rel: 'stylesheet', href: L.resource('view/vasle.css'), 'data-vasle-style': '1' });
			document.head.appendChild(style);
		}
		this.status = values[0] || {};
		this.data = values[1] || { subscriptions: [], servers: [] };
		this.firefox = values[2] || {};
		this.locations = values[3] || { locations: [] };
		this.tab = 'Overview';
		this.editSubscription = null;
		this.root = node('div', { 'class': 'vasle' });
		this.draw();
		var self = this;
		poll.add(function() { return self.refreshStatus(); }, 8);
		return this.root;
	},

	refreshStatus: function() {
		var self = this;
		return Promise.all([ api.status(), api.data() ]).then(function(values) {
			self.status = values[0] || {};
			self.data = values[1] || self.data;
			if (self.tab == 'Firefox')
				return Promise.all([ api.firefoxStatus(), api.firefoxLocations(), self.signInId ? api.firefoxSignInStatus(self.signInId) : Promise.resolve(null) ]).then(function(fx) {
					self.firefox = fx[0] || {};
					self.locations = fx[1] || { locations: [] };
					if (fx[2]) self.signInStatus = fx[2];
					self.draw();
				});
			self.draw();
		}).catch(function() {});
	},

	refreshAll: function() {
		var self = this;
		return Promise.all([ api.status(), api.data(), api.firefoxStatus(), api.firefoxLocations() ]).then(function(v) {
			self.status = v[0] || {};
			self.data = v[1] || self.data;
			self.firefox = v[2] || {};
			self.locations = v[3] || self.locations;
			return self.signInId ? api.firefoxSignInStatus(self.signInId).then(function(signin) { self.signInStatus = signin; self.draw(); }).catch(function() { self.draw(); }) : self.draw();
		});
	},

	perform: function(promise, message) {
		var self = this;
		return promise.then(function(result) {
			var error = rpcError(result);
			if (error) throw new Error(error);
			notify(message || 'Done', 'info');
			return self.refreshAll();
		}).catch(function(error) {
			notify(error.message || 'Operation failed', 'error');
		});
	},

	draw: function() {
		var self = this;
		var nav = [ 'Overview', 'Subscriptions', 'Xray Servers', 'Firefox VPN', 'Settings', 'Logs & Diagnostics' ];
		var heading = node('header', { 'class': 'vpn-header' }, [
			node('div', {}, [ text('h2', 'Vasle'), text('p', 'Manage the router’s VPN providers and Xray servers', 'vpn-muted') ]),
			text('span', this.status.provider || 'direct', 'vpn-provider-pill')
		]);
		var tabs = node('nav', { 'class': 'vpn-tabs', 'aria-label': 'Vasle sections' }, nav.map(function(name) {
			return button(name, function() { self.tab = name; self.draw(); }, self.tab == name ? 'vpn-tab-active' : '');
		}));
		var panel = this.renderTab();
		while (this.root.firstChild) this.root.removeChild(this.root.firstChild);
		this.root.appendChild(heading);
		this.root.appendChild(tabs);
		this.root.appendChild(panel);
	},

	renderTab: function() {
		switch (this.tab) {
		case 'Subscriptions': return this.renderSubscriptions();
		case 'Xray Servers': return this.renderServers();
		case 'Firefox VPN': return this.renderFirefox();
		case 'Settings': return this.renderSettings();
		case 'Logs & Diagnostics': return this.renderDiagnostics();
		default: return this.renderOverview();
		}
	},

	renderOverview: function() {
		var self = this, s = this.status || {}, selected = s.selected || {};
		var online = s.provider != 'direct' && (s.provider == 'xray' ? !!(s.xray && s.xray.running && s.transparent_proxy && s.transparent_proxy.running) : !!(s.firefox && s.firefox.running));
		var proxyState = s.transparent_proxy?.state || (s.transparent_proxy?.running ? 'active' : 'inactive');
		var uptime = s.uptime_seconds ? Math.floor(s.uptime_seconds / 60) + ' min' : '—';
		var stats = s.traffic || {};
		var server = selected.name || 'No server selected';
		var connection = node('div', { 'class': 'vpn-hero ' + (online ? 'is-online' : '') }, [
			node('div', {}, [ text('div', online ? 'Connected' : (s.provider == 'direct' ? 'Direct Internet' : 'Not connected'), 'vpn-hero-status'), text('div', s.provider == 'firefox' ? (s.firefox?.country || 'Firefox VPN') : server, 'vpn-hero-server') ]),
			text('span', uptime, 'vpn-uptime')
		]);
		var actions = node('div', { 'class': 'vpn-actions' }, [
			button('Connect Xray', function() { self.switchProvider('xray'); }, 'cbi-button-action'),
			button('Disconnect', function() { self.switchProvider('direct'); }, 'cbi-button-negative'),
			button('Restart Xray', function() { self.perform(api.serviceAction('restart'), 'Xray restarted'); })
		]);
		var statusGrid = node('div', { 'class': 'vpn-stat-grid' }, [
			this.statCard('Provider', s.provider || 'direct'),
			this.statCard('Selected server', server),
			this.statCard('Public IP', s.public_ip || 'Opt in from Settings'),
			this.statCard('Server latency', selected.latency != null ? selected.latency + ' ms' : 'Not tested'),
			this.statCard('Xray service', s.xray?.running ? 'Running' : 'Stopped'),
			this.statCard('Transparent proxy', s.transparent_proxy?.running ? 'Running' : 'Stopped'),
			this.statCard('WAN download', this.formatBytes(stats.download)),
			this.statCard('WAN upload', this.formatBytes(stats.upload))
		]);
		var quick = card('Quick controls', [
			connection, actions,
			proxyState == 'unhealthy' ? text('p', 'Vasle cannot verify its firewall and routing state. Disconnect or restart was refused when cleanup could not be confirmed; check Logs & Diagnostics before changing providers.', 'alert-message') :
			proxyState == 'transitioning' ? text('p', 'A Vasle networking operation is still in progress.', 'alert-message') : '',
			field('Connect automatically on router startup', select([ [ '0', 'Disabled' ], [ '1', 'Enabled' ] ], s.autoconnect ? '1' : '0', { change: function(ev) { self.perform(api.setAutostart(ev.target.value == '1'), 'Startup connection setting saved'); } }))
		]);
		return node('main', { 'class': 'vpn-content' }, [ quick, card('Router status', [ statusGrid ]) ]);
	},

	statCard: function(label, value) {
		return node('div', { 'class': 'vpn-stat' }, [ text('span', label, 'vpn-muted'), text('strong', value) ]);
	},

	formatBytes: function(value) {
		var n = Number(value || 0), units = [ 'B', 'KB', 'MB', 'GB', 'TB' ], i = 0;
		while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
		return n.toFixed(i ? 1 : 0) + ' ' + units[i];
	},

	switchProvider: function(provider) {
		if (provider != 'direct' && !confirm('Switch the router’s LAN traffic to ' + provider + '? Current connections may briefly reset.')) return;
		this.perform(api.setProvider(provider), provider == 'direct' ? 'Direct Internet selected' : provider + ' provider selected');
	},

	renderSubscriptions: function() {
		var self = this, subs = this.data.subscriptions || [];
		var draft = this.subscriptionDraft || (this.subscriptionDraft = { name: '', url: '', feed: '' });
		var name = input('Subscription name', draft.name || (this.editSubscription ? this.editSubscription.name : ''), 'text', {
			input: function(ev) { draft.name = ev.target.value; }
		});
		var url = input('HTTPS subscription URL (optional for pasted feeds)', draft.url || (this.editSubscription ? this.editSubscription.url || '' : ''), 'text', {
			input: function(ev) { draft.url = ev.target.value; }
		});
		var feed = node('textarea', {
			'class': 'vpn-input vpn-textarea',
			placeholder: 'Paste a Base64 subscription or vless:// / vmess:// links',
			input: function(ev) { draft.feed = ev.target.value; }
		});
		feed.value = draft.feed || '';
		var id = this.editSubscription ? this.editSubscription.id : '';
		var save = button(this.editSubscription ? 'Save changes and import feed' : 'Add subscription and import feed', function() {
			var n = name.value.trim(), u = url.value.trim(), raw = feed.value.trim();
			var requestedId = id || newSubscriptionId();
			if (!n) return notify('Enter a subscription name', 'error');
			if (!id && !u && !raw) return notify('Enter a subscription URL or paste a feed', 'error');
			if (!validSubscriptionId(requestedId)) return notify('Invalid subscription ID', 'error');
			var promise = api.saveSubscription(requestedId, n, u, true).then(function(result) {
				if (rpcError(result)) throw new Error(result.error);
				if (!result || typeof result != 'object' || result.result !== true)
					throw new Error('The router could not save this subscription');
				if (result && result.id && !validSubscriptionId(result.id))
					throw new Error('The router returned an invalid subscription ID');
				var savedId = result && result.id || requestedId;
				if (raw) {
					var parsed = profile.parseSubscription(raw);
					return api.replaceServers(savedId, parsed.servers).then(function(updated) {
						if (rpcError(updated)) throw new Error(updated.error);
						return { count: parsed.servers.length, duplicates: parsed.duplicates, errors: parsed.errors.length };
					});
				}
				return api.refreshSubscription(savedId).then(function(response) {
					if (rpcError(response)) throw new Error(response.error);
					var parsed = profile.parseSubscription(response.content);
					return api.replaceServers(savedId, parsed.servers).then(function(updated) {
						if (rpcError(updated)) throw new Error(updated.error);
						return { count: parsed.servers.length, duplicates: parsed.duplicates, errors: parsed.errors.length };
					});
				});
			}).then(function(result) {
				self.editSubscription = null;
				self.subscriptionDraft = { name: '', url: '', feed: '' };
				notify('Imported ' + result.count + ' servers; skipped ' + result.duplicates + ' duplicates and ' + result.errors + ' invalid entries', 'info');
				return self.refreshAll();
			}).catch(function(error) { notify(error.message || 'Subscription import failed', 'error'); });
			return promise;
		}, 'cbi-button-action');
		var list = subs.map(function(sub) {
			return node('div', { 'class': 'vpn-list-row' }, [
				node('div', {}, [ text('strong', sub.name), text('small', (sub.server_count || 0) + ' servers · ' + (sub.has_url ? 'URL saved' : 'local feed'), 'vpn-muted') ]),
				button('Edit', function() { self.editSubscription = sub; self.subscriptionDraft = { name: sub.name, url: sub.url || '', feed: '' }; self.draw(); }),
				button('Update', function() { self.updateSubscription(sub); }),
				button('Delete', function() { if (confirm('Delete this subscription and its servers?')) self.perform(api.deleteSubscription(sub.id), 'Subscription deleted'); }, 'cbi-button-negative')
			]);
		});
		return node('main', { 'class': 'vpn-content' }, [
			card('Add or edit a subscription', [
				this.editSubscription ? text('p', 'Editing: ' + this.editSubscription.name, 'vpn-muted') : '',
				field('Name', name), field('Subscription URL', url), field('Feed contents', feed), save,
				this.editSubscription ? button('Cancel editing', function() { self.editSubscription = null; self.subscriptionDraft = { name: '', url: '', feed: '' }; self.draw(); }) : ''
			]),
			card('Saved subscriptions', list.length ? list : [ text('p', 'No subscriptions yet. Add a URL or paste a feed above.', 'vpn-muted') ], button('Update all online subscriptions', function() {
				api.refreshAll().then(function(result) {
					if (rpcError(result)) throw new Error(result.error);
					var failures = (result.results || []).filter(function(item) { return item.error; }).length;
					notify('Updated ' + ((result.results || []).length - failures) + ' subscriptions; ' + failures + ' failed', failures ? 'error' : 'info');
					return self.refreshAll();
				}).catch(function(e) { notify(e.message || 'Subscription update failed', 'error'); });
			}))
		]);
	},

	updateSubscription: function(sub) {
		var self = this;
		this.perform(api.refreshSubscription(sub.id).then(function(result) {
			if (rpcError(result)) throw new Error(result.error);
			var parsed = profile.parseSubscription(result.content);
			return api.replaceServers(sub.id, parsed.servers).then(function(updated) {
				if (rpcError(updated)) throw new Error(updated.error);
				return { result: true, count: parsed.servers.length, duplicates: parsed.duplicates };
			});
		}).then(function(result) {
			notify('Updated ' + sub.name + ': ' + result.count + ' servers, ' + result.duplicates + ' duplicates skipped', 'info');
			return self.refreshAll();
		}), 'Subscription updated');
	},

	renderServers: function() {
		var self = this, servers = (this.data.servers || []).slice(), search = input('Search name, protocol, or location', '', 'search');
		var sort = select([ [ 'name', 'Name' ], [ 'latency', 'Latency' ], [ 'protocol', 'Protocol' ] ], 'name');
		var filterRows = function() {
			var q = search.value.toLowerCase(), key = sort.value;
			var rows = servers.filter(function(server) { return !q || [ server.name, server.protocol, server.address ].join(' ').toLowerCase().indexOf(q) >= 0; });
			rows.sort(function(a, b) { if (key == 'latency') return (a.latency == null ? 99999 : a.latency) - (b.latency == null ? 99999 : b.latency); return String(a[key] || '').localeCompare(String(b[key] || '')); });
			return rows.map(function(server) {
				var selected = self.data.selected_server == server.id;
				var sub = (self.data.subscriptions || []).find(function(item) { return item.id == server.subscription_id; });
				return node('tr', {}, [
					node('td', {}, [ text('strong', server.name), text('small', server.address + ':' + server.port, 'vpn-muted') ]),
					text('td', (server.protocol || '').toUpperCase()),
					text('td', sub ? sub.name : '—'),
					text('td', server.network + ' · ' + server.security),
					text('td', server.latency != null ? server.latency + ' ms' : '—'),
					text('td', server.availability || 'Unknown'),
					node('td', { 'class': 'vpn-row-actions' }, [
						button(selected ? 'Selected' : 'Connect', function() { self.connectServer(server); }, selected ? '' : 'cbi-button-action'),
						button(server.favorite ? '★' : '☆', function() { self.perform(api.setFavorite(server.id, !server.favorite), 'Favorite updated'); }),
						button('Test', function() { self.perform(api.testLatency(server.id), 'Latency test finished'); })
					])
				]);
			});
		};
		var table = node('div', { 'class': 'vpn-table-wrap' }, [ node('table', { 'class': 'table vpn-table' }, [
			node('thead', {}, [ node('tr', {}, [ 'Server', 'Protocol', 'Subscription', 'Transport / security', 'Latency', 'Availability', 'Actions' ].map(function(h) { return text('th', h); }) ) ]),
			node('tbody', {}, filterRows())
		]) ]);
		var update = function() { var tbody = table.querySelector('tbody'); while (tbody.firstChild) tbody.removeChild(tbody.firstChild); filterRows().forEach(function(row) { tbody.appendChild(row); }); };
		search.addEventListener('input', update); sort.addEventListener('change', update);
		var testAll = button('Test all servers', function() {
			var queue = servers.slice(), active = 0, finished = 0;
			if (!queue.length) return notify('No servers to test', 'info');
			var next = function() {
				if (!queue.length) { if (!active) self.refreshAll().then(function() { notify('Tested ' + finished + ' servers', 'info'); }); return; }
				var server = queue.shift(); active++;
				api.testLatency(server.id).catch(function() {}).finally(function() { active--; finished++; next(); });
			};
			for (var i = 0; i < Math.min(3, queue.length); i++) next();
		});
		var fastest = button('Connect fastest available', function() {
			var queue = servers.slice(), active = 0, results = [], done = 0;
			if (!queue.length) return notify('No servers to test', 'info');
			var next = function() {
				if (!queue.length) { if (!active && done == servers.length) { results.sort(function(a,b) { return a.latency-b.latency; }); if (!results.length) return notify('No server responded to ping', 'error'); self.connectServer(results[0]); } return; }
				var server = queue.shift(); active++; done++;
				api.testLatency(server.id).then(function(r) { if (r && r.latency != null) results.push({ id: server.id, name: server.name, latency: r.latency }); }).catch(function() {}).finally(function() { active--; next(); });
			};
			for (var i = 0; i < Math.min(3, queue.length); i++) next();
		});
		return node('main', { 'class': 'vpn-content' }, [
			card('Xray servers', [ field('Search', search), field('Sort by', sort), node('div', { 'class': 'vpn-actions' }, [ testAll, fastest ]), table ]),
			this.renderManualServerCard()
		]);
	},

	connectServer: function(server) {
		var self = this;
		var connect = function() {
			return api.selectServer(server.id).then(function(result) {
				if (rpcError(result)) throw new Error(result.error);
				return (self.status.provider || 'direct') == 'xray' ? { result: true } : api.setProvider('xray');
			}).then(function(result) {
				if (rpcError(result)) throw new Error(result.error);
				notify('Connected to ' + server.name, 'info');
				return self.refreshAll();
			}).catch(function(error) { notify(error.message || 'Could not connect to server', 'error'); });
		};
		if ((this.status.provider || 'direct') != 'xray' && !confirm('Connect the router’s LAN traffic to ' + server.name + '?')) return;
		connect();
	},

	renderManualServerCard: function() {
		var self = this;
		var protocol = select([ [ 'vless', 'VLESS' ], [ 'vmess', 'VMess' ] ], 'vless');
		var name = input('Name');
		var address = input('Server address');
		var port = input('Port', '443', 'number');
		var userId = input('UUID / ID');
		var network = select([ [ 'tcp', 'TCP' ], [ 'ws', 'WebSocket' ], [ 'grpc', 'gRPC' ], [ 'httpupgrade', 'HTTPUpgrade' ], [ 'http', 'HTTP/2' ] ], 'tcp');
		var security = select([ [ 'tls', 'TLS' ], [ 'reality', 'REALITY' ], [ 'none', 'None' ] ], 'tls');
		var serverName = input('TLS server name / SNI');
		var publicKey = input('REALITY public key (if used)');
		var flow = input('VLESS flow (optional)');
		var host = input('WebSocket host / authority (optional)');
		var path = input('Path (optional)', '/');
		var serviceName = input('gRPC service name (optional)');
		return card('Add a manual server or import a link', [
			field('Protocol', protocol), field('Name', name), field('Address', address), field('Port', port), field('UUID / ID', userId),
			field('Transport', network), field('Security', security), field('TLS server name', serverName), field('REALITY public key', publicKey),
			field('VLESS flow', flow), field('WebSocket host', host), field('Path', path), field('gRPC service name', serviceName),
			button('Add manual server', function() {
				try {
					var server = profile.normalizeManual({ protocol: protocol.value, name: name.value, address: address.value, port: port.value, userId: userId.value, network: network.value, security: security.value, serverName: serverName.value, publicKey: publicKey.value, flow: flow.value, host: host.value, path: path.value, serviceName: serviceName.value });
					self.perform(api.addManualServer(server), 'Manual server saved');
				}
				catch (e) { notify(e.message, 'error'); }
			}, 'cbi-button-action'),
			text('p', 'Manual profiles stay on the router. Import subscription links from the Subscriptions page.', 'vpn-muted')
		]);
	},

	renderFirefox: function() {
		var self = this, fx = this.firefox || {}, locations = Array.isArray(this.locations.locations) ? this.locations.locations : [];
		var locationOptions = [ [ 'fastest', 'Fastest location' ] ].concat(locations.map(function(x) { return [ x.country_code || x.code || '', (x.country_name || x.name || x.country_code || x.code || '') + (x.city_name ? ' · ' + x.city_name : '') ]; }).filter(function(x) { return x[0]; }));
		var location = select(locationOptions, 'fastest');
		var email = input('Firefox Account email', '', 'email');
		var password = input('Firefox Account password', '', 'password', { autocomplete: 'new-password' });
		var status = fx.available ? (fx.running ? 'Core running' : 'Core stopped') : 'Optional Arman VPN core not installed';
		var body = [ text('p', status, 'vpn-status-line'), text('p', fx.message || fx.error || 'The Arman core provides the Firefox VPN proxy and account session.', 'vpn-muted') ];
		if (!fx.available) body.push(text('p', 'Install and configure the optional Arman VPN core separately before using Firefox VPN.', 'vpn-muted'));
		(fx.accounts || []).forEach(function(account) { body.push(text('p', account.email + (account.status ? ' · ' + account.status : ''), 'vpn-muted')); });
		if (fx.available) body.push(node('div', { 'class': 'vpn-actions' }, [
			button('Connect Firefox VPN', function() { self.switchProvider('firefox'); }, 'cbi-button-action'),
			button('Disconnect Firefox VPN', function() { self.perform(api.firefoxPower(false), 'Firefox VPN disconnected'); })
		]));
		body.push(field('Country / location', location));
		body.push(button('Select location', function() { self.perform(api.firefoxSelectLocation(location.value), 'Firefox VPN location updated'); }));
		body.push(text('p', 'Firefox VPN integration is optional. The core runs a local SOCKS5 proxy on port 10810; this panel does not install it or expose it to WAN.', 'vpn-muted'));
		if (fx.available && !fx.signed_in) body.push(node('div', { 'class': 'vpn-form-grid' }, [
			field('Firefox Account email', email), field('Password', password),
			button('Sign in', function() {
				api.firefoxSignIn(email.value, password.value).then(function(result) {
					if (rpcError(result)) throw new Error(result.error);
					self.signInId = result.id || result.signin_id || '';
					self.signInStatus = result;
					password.value = '';
					if (!self.signInId) notify(result.message || 'Sign-in request submitted', 'info');
					self.refreshAll();
				}).catch(function(e) { password.value = ''; notify(e.message || 'Sign-in failed', 'error'); });
			}, 'cbi-button-action')
		]));
		if (this.signInStatus && this.signInId) {
			var answer = input(this.signInStatus.message || 'Verification code', '', 'text');
			body.push(card('Sign-in verification', [
				text('p', this.signInStatus.message || this.signInStatus.step || 'Complete the requested verification.'),
				this.signInStatus.error ? text('p', this.signInStatus.error, 'alert-message') : '',
				this.signInStatus.step && this.signInStatus.step != 'done' && this.signInStatus.step != 'failed' ? field('Verification response', answer) : '',
				this.signInStatus.step && this.signInStatus.step != 'done' && this.signInStatus.step != 'failed' ? button('Submit response', function() { self.perform(api.firefoxSignInAnswer(self.signInId, answer.value), 'Verification response submitted'); }) : ''
			]));
			if (this.signInStatus.step == 'done' || this.signInStatus.step == 'failed' || this.signInStatus.step == 'cancelled') this.signInId = null;
		}
		return node('main', { 'class': 'vpn-content' }, [ card('Firefox VPN', body) ]);
	},

	renderSettings: function() {
		var self = this, s = this.status || {};
		var provider = select([ [ 'direct', 'Direct Internet' ], [ 'xray', 'Xray' ], [ 'firefox', 'Firefox VPN' ] ], s.provider || 'direct');
		var auto = select([ [ '0', 'Disabled' ], [ '1', 'Enabled' ] ], s.autoconnect ? '1' : '0');
		var routerProxy = select([ [ '0', 'Disabled' ], [ '1', 'Enabled' ] ], s.proxy_router ? '1' : '0');
		var publicIp = select([ [ '0', 'Disabled' ], [ '1', 'Enabled' ] ], s.public_ip_enabled ? '1' : '0');
		var autoUpdate = select([ [ '0', 'Disabled' ], [ '1', 'Enabled' ] ], s.auto_update ? '1' : '0');
		var updateHours = select([ [ '1', 'Every hour' ], [ '3', 'Every 3 hours' ], [ '6', 'Every 6 hours' ], [ '12', 'Every 12 hours' ], [ '24', 'Daily' ] ], String(s.refresh_hours || 6));
		return node('main', { 'class': 'vpn-content' }, [
			card('Provider and startup', [
				field('Active provider', provider),
				button('Apply provider', function() { self.switchProvider(provider.value); }, 'cbi-button-action'),
				field('Connect provider on router startup', auto),
				button('Save startup setting', function() { self.perform(api.setAutostart(auto.value == '1'), 'Startup setting saved'); }),
				text('p', 'Only one provider is active at a time. Selecting a provider changes the router’s LAN routing.', 'vpn-muted')
			]),
			card('Router traffic', [
				field('Route router traffic through Xray', routerProxy),
				button('Save router traffic setting', function() {
					self.perform(api.setRouterProxy(routerProxy.value == '1'), 'Router traffic setting saved. Restart Vasle to apply it.');
				}),
				text('p', 'Applies when Vasle starts or reloads. Proxies outbound TCP and UDP from the router. Local traffic, DNS on port 53, and replies to incoming connections stay direct.', 'vpn-muted')
			]),
			card('Public IP lookup', [
				field('Display public IP', publicIp),
				button('Save public IP setting', function() {
					if (publicIp.value == '1' && !confirm('This sends a request to checkip.amazonaws.com to read the router’s public IP. Continue?')) return;
					self.perform(api.setPublicIp(publicIp.value == '1'), 'Public IP setting saved');
				}),
				text('p', 'The lookup stays disabled until you enable it here.', 'vpn-muted')
			]),
			card('Subscription update schedule', [
				field('Refresh subscriptions automatically', autoUpdate),
				field('Subscription refresh interval', updateHours),
				button('Save subscription schedule', function() { self.perform(api.setAutoUpdate(autoUpdate.value == '1', Number(updateHours.value)), 'Subscription schedule saved'); }),
				text('p', 'When enabled, the router periodically downloads saved HTTPS subscription URLs. Local pasted feeds are not refreshed.', 'vpn-muted')
			]),
			this.renderXrayOptions()
		]);
	},

	renderXrayOptions: function() {
		var self = this;
		var stored = this.data.xray_options || {
			dns: { mode: 'current', servers: [], queryStrategy: 'current' },
			routing: { domainStrategy: 'current', rules: [] }
		};
		var draft = this.xrayOptionsDraft || (this.xrayOptionsDraft = {
			dns: {
				mode: stored.dns?.mode || 'current',
				servers: Array.isArray(stored.dns?.servers) ? stored.dns.servers.join('\n') : '',
				queryStrategy: stored.dns?.queryStrategy || 'current'
			},
			routing: {
				domainStrategy: stored.routing?.domainStrategy || 'current',
				rules: Array.isArray(stored.routing?.rules) ? JSON.parse(JSON.stringify(stored.routing.rules)) : []
			}
		});
		var dnsServers;
		var dnsMode = select([
			[ 'current', 'Keep current Xray DNS servers' ],
			[ 'udp', 'UDP DNS' ],
			[ 'tcp', 'TCP DNS' ],
			[ 'tcp-local', 'TCP DNS (direct/local)' ],
			[ 'doh', 'DNS over HTTPS (DoH)' ],
			[ 'doh-local', 'DoH (direct/local)' ],
			[ 'doq-local', 'DNS over QUIC (direct/local)' ]
		], draft.dns.mode, { change: function(ev) {
			draft.dns.mode = ev.target.value;
			if (dnsServers) {
				dnsServers.disabled = ev.target.value == 'current';
				dnsServers.placeholder = ev.target.value.indexOf('doh') == 0 ? 'https://dns.google/dns-query' : '1.1.1.1\n8.8.8.8';
			}
		} });
		var dnsServerAttrs = {
			'class': 'vpn-input vpn-textarea', rows: 4,
			placeholder: draft.dns.mode.indexOf('doh') == 0 ? 'https://dns.google/dns-query' : '1.1.1.1\n8.8.8.8',
			input: function(ev) { draft.dns.servers = ev.target.value; }
		};
		if (draft.dns.mode == 'current')
			dnsServerAttrs.disabled = true;
		dnsServers = node('textarea', dnsServerAttrs, [ draft.dns.servers || '' ]);
		var queryStrategy = select([
			[ 'current', 'Keep current strategy' ], [ 'UseIP', 'IPv4 and IPv6' ],
			[ 'UseIPv4', 'IPv4 only' ], [ 'UseIPv6', 'IPv6 only' ], [ 'UseSystem', 'Follow system gateways' ]
		], draft.dns.queryStrategy, { change: function(ev) { draft.dns.queryStrategy = ev.target.value; } });
		var domainStrategy = select([
			[ 'current', 'Keep current strategy' ], [ 'AsIs', 'Match domain names only' ],
			[ 'IPIfNonMatch', 'Resolve if no domain rule matches' ], [ 'IPOnDemand', 'Resolve when an IP rule is reached' ]
		], draft.routing.domainStrategy, { change: function(ev) { draft.routing.domainStrategy = ev.target.value; } });
		var tags = this.data.outbound_tags || [];
		var activeRouting = this.data.active_routing || { domainStrategy: 'AsIs', rules: [] };
		var activeRules = Array.isArray(activeRouting.rules) ? activeRouting.rules : [];
		var activeRuleRows = activeRules.map(function(rule, index) {
			var action = rule.editable ? button('Edit', function() {
				self.xrayRoutingRuleDraft = {
					index: rule.baselineIndex,
					domain: routingValue(rule.domain || []), ip: routingValue(rule.ip || []),
					port: routingValue(rule.port || ''), network: routingValue(rule.network || ''),
					protocol: routingValue(rule.protocol || []), inboundTag: routingValue(rule.inboundTag || []),
					outboundTag: rule.outboundTag
				};
				self.draw();
			}, 'cbi-button') : text('span', rule.protected ? 'Protected' : 'Read-only', 'vpn-muted');
			var editor = self.xrayRoutingRuleDraft && self.xrayRoutingRuleDraft.index == rule.baselineIndex ? self.renderXrayRoutingRuleEditor() : null;
			return activeRoutingRule(rule, index, action, editor);
		});
		var ruleRows = draft.routing.rules.map(function(rule, index) {
			var choices = tags.map(function(tag) { return [ tag, tag ]; });
			if (rule.outboundTag && !tags.includes(rule.outboundTag))
				choices.push([ rule.outboundTag, rule.outboundTag + ' (not in current config)' ]);
			if (!choices.length) choices = [ [ '', 'No Xray outbounds found' ] ];
			var action = select(choices, rule.outboundTag, { change: function(ev) { rule.outboundTag = ev.target.value; } });
			var network = select([
				[ '', 'Any network' ], [ 'tcp', 'TCP' ], [ 'udp', 'UDP' ], [ 'tcp,udp', 'TCP and UDP' ]
			], rule.network || '', { change: function(ev) { rule.network = ev.target.value; } });
			return node('section', { 'class': 'vpn-rule-row' }, [
				node('div', { 'class': 'vpn-rule-title' }, [ text('strong', 'Rule ' + (index + 1)) ]),
				field('Domains (comma-separated)', input('geosite:cn, domain:example.com', rule.domain || '', 'text', { input: function(ev) { rule.domain = ev.target.value; } })),
				field('IPs / CIDRs (comma-separated)', input('geoip:ir, 192.0.2.0/24', rule.ip || '', 'text', { input: function(ev) { rule.ip = ev.target.value; } })),
				field('Ports / ranges', input('80,443,1000-2000', rule.port || '', 'text', { input: function(ev) { rule.port = ev.target.value; } })),
				field('Network', network), field('Send matching traffic to', action),
				node('div', { 'class': 'vpn-actions vpn-rule-actions' }, [
					button('↑', function() { if (index > 0) { draft.routing.rules.splice(index, 1); draft.routing.rules.splice(index - 1, 0, rule); self.draw(); } }, '', { title: 'Move rule up', disabled: index == 0 }),
					button('↓', function() { if (index < draft.routing.rules.length - 1) { draft.routing.rules.splice(index, 1); draft.routing.rules.splice(index + 1, 0, rule); self.draw(); } }, '', { title: 'Move rule down', disabled: index == draft.routing.rules.length - 1 }),
					button('Remove', function() { draft.routing.rules.splice(index, 1); self.draw(); }, 'cbi-button-negative')
				])
			]);
		});
		var save = button('Apply DNS and routing settings', function() {
			if (self.status.xray?.running && !confirm('Applying these settings restarts Xray. VPN connections may briefly drop. Continue?')) return;
			var options = {
				dns: {
					mode: dnsMode.value,
					servers: dnsServers.value,
					queryStrategy: queryStrategy.value
				},
				routing: {
					domainStrategy: domainStrategy.value,
					rules: draft.routing.rules
				}
			};
			api.saveXrayOptions(options).then(function(result) {
				if (rpcError(result)) throw new Error(result.error);
				self.xrayOptionsDraft = null;
				notify(result.restarted ? 'DNS and routing saved; Xray restarted' : 'DNS and routing saved', 'info');
				return self.refreshAll();
			}).catch(function(error) { notify(error.message || 'Could not save Xray settings', 'error'); });
		}, 'cbi-button-action');
		var reset = button('Restore existing Xray DNS and routing', function() {
			if (self.status.xray?.running && !confirm('Restoring the original Xray DNS and routing restarts Xray. Continue?')) return;
			var options = {
				dns: { mode: 'current', servers: '', queryStrategy: 'current' },
				routing: { domainStrategy: 'current', rules: [], restoreBaseline: true }
			};
			self.xrayOptionsDraft = null;
			self.perform(api.saveXrayOptions(options), 'Existing Xray DNS and routing restored');
		});
		return card('Xray DNS and routing', [
			text('p', 'Enter one DNS server per line. UDP/TCP and DoQ accept an IP or hostname with an optional port; DoH requires an HTTPS URL. The direct/local modes bypass Xray routing and use the router’s WAN path.', 'vpn-muted'),
			field('DNS transport', dnsMode), field('DNS servers', dnsServers), field('Address query strategy', queryStrategy),
			field('Domain matching strategy', domainStrategy),
			text('p', 'Vasle rules are checked from top to bottom. Keep one or more match fields empty to match only the fields you enter. For domain-based IP matching, use IPIfNonMatch or IPOnDemand. DNS interception and private-network bypass rules remain protected.', 'vpn-muted'),
			node('div', { 'class': 'vpn-rule-list' }, ruleRows.length ? ruleRows : [ text('p', 'No additional Vasle rules.', 'vpn-muted') ]),
			node('section', { 'class': 'vpn-active-routing' }, [
				text('h4', 'Active Xray rules'),
				text('p', 'Rules are checked in order. Edit changes the selected existing rule and restarts Xray after validation. DNS interception and private-network bypass rules are protected.', 'vpn-muted'),
				text('p', 'Domain strategy: ' + (activeRouting.domainStrategy || 'AsIs'), 'vpn-muted'),
				node('div', { 'class': 'vpn-active-rule-list' }, activeRules.length ? activeRuleRows : [ text('p', 'No active Xray routing rules.', 'vpn-muted') ])
			]),
			button('Add routing rule', function() {
				var target = tags.includes('proxy') ? 'proxy' : (tags[0] || '');
				draft.routing.rules.push({ domain: '', ip: '', port: '', network: '', outboundTag: target });
				self.draw();
			}),
			node('div', { 'class': 'vpn-actions' }, [ save, reset ]),
			text('p', 'Supported DNS transports: UDP, TCP, DoH, and local DoQ. DNS-over-TLS is not exposed by this Xray DNS configuration. Use the installed Xray outbounds as routing targets.', 'vpn-muted')
		]);
	},

	renderXrayRoutingRuleEditor: function() {
		var self = this, draft = this.xrayRoutingRuleDraft, tags = this.data.outbound_tags || [];
		var choices = tags.map(function(tag) { return [ tag, tag ]; });
		if (draft.outboundTag && !tags.includes(draft.outboundTag))
			choices.push([ draft.outboundTag, draft.outboundTag + ' (not in current config)' ]);
		var outbound = select(choices, draft.outboundTag, { change: function(ev) { draft.outboundTag = ev.target.value; } });
		var network = select([
			[ '', 'Any network' ], [ 'tcp', 'TCP' ], [ 'udp', 'UDP' ], [ 'tcp,udp', 'TCP and UDP' ]
		], draft.network, { change: function(ev) { draft.network = ev.target.value; } });
		return node('div', { 'class': 'vpn-active-rule-editor' }, [
			text('p', 'Edit this existing rule. Other Xray fields are kept as they are.', 'vpn-muted'),
			field('Domains (comma-separated)', input('domain:example.com, regexp:.*\\.ir$', draft.domain, 'text', { input: function(ev) { draft.domain = ev.target.value; } })),
			field('IPs / CIDRs (comma-separated)', input('geoip:ir, 192.0.2.0/24', draft.ip, 'text', { input: function(ev) { draft.ip = ev.target.value; } })),
			field('Ports / ranges', input('80,443,1000-2000', draft.port, 'text', { input: function(ev) { draft.port = ev.target.value; } })),
			field('Network', network),
			field('Protocols (comma-separated)', input('bittorrent', draft.protocol, 'text', { input: function(ev) { draft.protocol = ev.target.value; } })),
			field('Inbound tags (comma-separated)', input('transparent', draft.inboundTag, 'text', { input: function(ev) { draft.inboundTag = ev.target.value; } })),
			field('Send matching traffic to', outbound),
			node('div', { 'class': 'vpn-actions' }, [
				button('Save rule', function() {
					if (self.status.xray?.running && !confirm('Saving this rule restarts Xray. VPN connections may briefly drop. Continue?')) return;
					var rule = {
						domain: draft.domain, ip: draft.ip, port: draft.port, network: draft.network,
						protocol: draft.protocol, inboundTag: draft.inboundTag, outboundTag: draft.outboundTag
					};
					api.saveXrayRoutingRule(draft.index, rule).then(function(result) {
						if (rpcError(result)) throw new Error(result.error);
						self.xrayRoutingRuleDraft = null;
						notify(result.restarted ? 'Xray rule saved; Xray restarted' : 'Xray rule saved', 'info');
						return self.refreshAll();
					}).catch(function(error) { notify(error.message || 'Could not save Xray rule', 'error'); });
				}, 'cbi-button-action'),
				button('Cancel', function() { self.xrayRoutingRuleDraft = null; self.draw(); })
			])
		]);
	},

	renderDiagnostics: function() {
		var self = this, diag = this.diagnosticResult || {};
		var logText = this.logResult && this.logResult.lines ? this.logResult.lines.join('\n') : '';
		return node('main', { 'class': 'vpn-content' }, [
			card('Service health and connectivity', [
				button('Run DNS and service checks', function() { api.diagnostics().then(function(result) { if (rpcError(result)) throw new Error(result.error); self.diagnosticResult = result; self.draw(); }).catch(function(e) { notify(e.message, 'error'); }); }, 'cbi-button-action'),
				button('Test internet connection', function() { api.internetTest().then(function(result) { if (rpcError(result)) throw new Error(result.error); notify(result.detail + ' (' + result.http_status + ', ' + result.seconds + ' s)', result.ok ? 'info' : 'error'); }).catch(function(e) { notify(e.message, 'error'); }); }),
				diag.dns ? text('p', 'DNS: ' + (diag.dns.ok ? 'OK' : 'Failed') + ' · ' + diag.dns.summary) : text('p', 'Run checks to inspect DNS, Xray, transparent proxy, and optional Firefox VPN.'),
				diag.internet_test ? text('p', diag.internet_test, 'vpn-muted') : ''
			]),
			card('Redacted service logs', [
				button('Load logs', function() { api.logs().then(function(result) { self.logResult = result; self.draw(); }); }),
				button('Clear system log buffer', function() { if (confirm('This clears the shared system log buffer for all services. Continue?')) self.perform(api.clearLogs(), 'System log buffer cleared'); }, 'cbi-button-negative'),
				node('pre', { 'class': 'vpn-log' }, [ logText || 'No logs loaded.' ])
			]),
			card('Support information', [ text('p', 'Xray, transparent proxy, and Arman VPN log entries are redacted before display. Authentication tokens, subscription URLs, and UUIDs are hidden.') ])
		]);
	}
});
