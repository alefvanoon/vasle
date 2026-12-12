// Generated from frontend/ by npm run build.
'use strict';
'require view';
'require rpc';
'require ui';
'require poll';
'require vasle.profile as profile';

{
const exports = {};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createComponents = createComponents;
function createComponents(element) {
    const translate = typeof _ === 'function' ? _ : (label) => label;
    function node(tag, attrs, children) {
        return element(tag, attrs || {}, children || []);
    }
    function text(tag, value, cls) {
        return node(tag, cls ? { class: cls } : {}, [
            value == null ? '' : String(value),
        ]);
    }
    function button(label, fn, cls, attrs) {
        return node('button', Object.assign({ class: 'cbi-button ' + (cls || ''), click: fn, type: 'button' }, attrs || {}), [translate(label)]);
    }
    function input(placeholder, value, type, attrs) {
        return node('input', Object.assign({
            class: 'vpn-input',
            placeholder: translate(placeholder),
            value: value || '',
            type: type || 'text',
        }, attrs || {}));
    }
    function select(options, value, attrs) {
        return node('select', Object.assign({ class: 'vpn-input', 'aria-label': translate('Select value') }, attrs || {}), options.map((option) => {
            const optionAttrs = {
                value: option[0],
            };
            if (option[0] === value) {
                optionAttrs.selected = true;
            }
            return node('option', optionAttrs, [option[1]]);
        }));
    }
    function field(label, control) {
        return node('label', { class: 'vpn-field' }, [
            text('span', translate(label)),
            control,
        ]);
    }
    function card(title, body, extra) {
        return node('section', { class: 'vpn-card' }, [
            node('div', { class: 'vpn-card-head' }, [
                text('h3', translate(title)),
                extra || '',
            ]),
            node('div', { class: 'vpn-card-body' }, body || []),
        ]);
    }
    function routingValue(value) {
        if (Array.isArray(value)) {
            return value
                .map((item) => {
                return typeof item === 'string' ? item : JSON.stringify(item);
            })
                .join(', ');
        }
        return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
    }
    function activeRoutingRule(rule, index, action, editor) {
        const target = rule.outboundTag ||
            (rule.balancerTag
                ? 'balancer: ' + rule.balancerTag
                : 'no outbound target');
        const fields = [
            ['Domains', rule.domain],
            ['IP ranges', rule.ip],
            ['Ports', rule.port],
            ['Network', rule.network],
            ['Protocols', rule.protocol],
            ['Inbound', rule.inboundTag],
            ['Source', rule.source],
            ['Users', rule.user],
            ['Attributes', rule.attrs],
        ].filter((entry) => {
            return entry[1] != null && routingValue(entry[1]) !== '';
        });
        return node('section', { class: 'vpn-active-rule' }, [
            node('div', { class: 'vpn-active-rule-head' }, [
                node('strong', {}, [
                    'Rule ' + (index + 1),
                    rule.protected ? ' · Protected' : '',
                ]),
                node('div', { class: 'vpn-active-rule-tools' }, [
                    text('span', '→ ' + target, 'vpn-active-rule-target'),
                    action || '',
                ]),
            ]),
            fields.length
                ? node('div', { class: 'vpn-active-rule-matches' }, fields.map((entry) => {
                    return text('span', entry[0] + ': ' + routingValue(entry[1]), 'vpn-active-rule-match');
                }))
                : text('p', 'Matches all traffic', 'vpn-muted'),
            editor || '',
        ]);
    }
    function navigation(names, active, selectTab) {
        return node('nav', { class: 'vpn-tabs', 'aria-label': translate('Vasle sections') }, names.map((name, index) => button(name, () => selectTab(name), active === name ? 'vpn-tab-active' : '', {
            'aria-current': active === name ? 'page' : 'false',
            keydown(event) {
                if (event.altKey ||
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey)
                    return;
                const direction = getComputedStyle(event.currentTarget)
                    .direction === 'rtl'
                    ? -1
                    : 1;
                let next;
                switch (event.key) {
                    case 'Home':
                        next = 0;
                        break;
                    case 'End':
                        next = names.length - 1;
                        break;
                    case 'ArrowLeft':
                        next = index - direction;
                        break;
                    case 'ArrowRight':
                        next = index + direction;
                        break;
                    default:
                        return;
                }
                event.preventDefault();
                selectTab(names[(next + names.length) % names.length]);
            },
        })));
    }
    return {
        navigation,
        node,
        text,
        button,
        input,
        select,
        field,
        card,
        routingValue,
        activeRoutingRule,
    };
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.visibleServers = visibleServers;
function visibleServers(servers, filters) {
    const query = filters.search.trim().toLowerCase();
    return servers
        .filter((server) => {
        if (filters.subscription &&
            filters.subscription !== server.subscription_id)
            return false;
        if (filters.favorites === 'only' && !server.favorite)
            return false;
        return [server.name, server.address, server.protocol, server.network]
            .join(' ')
            .toLowerCase()
            .includes(query);
    })
        .sort((a, b) => {
        if (filters.sort === 'latency')
            return ((a.latency ?? Infinity) - (b.latency ?? Infinity) ||
                a.name.localeCompare(b.name));
        if (filters.sort === 'protocol')
            return (a.protocol.localeCompare(b.protocol) || a.name.localeCompare(b.name));
        return a.name.localeCompare(b.name);
    });
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApi = createApi;
/** Binds LuCI RPC calls using the Vasle method contracts. */
function createApi(rpc) {
    function call(method, ...params) {
        const invoke = rpc.declare({
            object: 'luci.vasle',
            method,
            params,
            expect: {},
        });
        return async (...args) => {
            const response = await invoke(...args);
            if (!response ||
                typeof response !== 'object' ||
                Array.isArray(response)) {
                throw new Error('Invalid RPC response for ' + method);
            }
            return response;
        };
    }
    return {
        status: call('status'),
        data: call('getData'),
        diagnostics: call('diagnostics'),
        logs: call('logs'),
        saveSubscription: call('saveSubscription', 'id', 'name', 'url', 'enabled'),
        deleteSubscription: call('deleteSubscription', 'id'),
        refreshSubscription: call('refreshSubscription', 'id'),
        refreshAll: call('refreshAll'),
        refreshProgress: call('refreshProgress', 'token'),
        cancelRefresh: call('cancelRefresh', 'token'),
        replaceServers: call('replaceServers', 'subscription_id', 'servers'),
        addManualServer: call('addManualServer', 'server'),
        setFavorite: call('setFavorite', 'id', 'favorite'),
        selectServer: call('selectServer', 'id'),
        saveXrayOptions: call('saveXrayOptions', 'options'),
        saveXrayRoutingRule: call('saveXrayRoutingRule', 'index', 'rule'),
        setProvider: call('setProvider', 'provider'),
        serviceAction: call('serviceAction', 'action'),
        setAutostart: call('setAutostart', 'enabled'),
        setProtection: call('setProtection', 'strict_dns', 'kill_switch', 'monitor', 'fallback'),
        setRouterProxy: call('setRouterProxy', 'enabled'),
        setPublicIp: call('setPublicIp', 'enabled'),
        setTunnelStats: call('setTunnelStats', 'enabled'),
        setAutoUpdate: call('setAutoUpdate', 'enabled', 'hours'),
        internetTest: call('internetTest'),
        testLatency: call('testLatency', 'id'),
        firefoxStatus: call('firefoxStatus'),
        firefoxLocations: call('firefoxLocations'),
        firefoxPower: call('firefoxPower', 'on'),
        firefoxSignIn: call('firefoxSignIn', 'email', 'password'),
        firefoxSignInStatus: call('firefoxSignInStatus', 'id'),
        firefoxSignInAnswer: call('firefoxSignInAnswer', 'id', 'value'),
        firefoxSelectLocation: call('firefoxSelectLocation', 'country'),
    };
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.createActions = createActions;
function createActions(api, ui, { text, button, node }, notify) {
    function assertRpcSuccess(result) {
        if (result &&
            typeof result === 'object' &&
            'result' in result &&
            result.result === false &&
            !('error' in result && result.error))
            throw new Error('Operation failed');
        if (result &&
            typeof result === 'object' &&
            'error' in result &&
            result.error) {
            throw new Error(String(result.error));
        }
    }
    async function waitForRefresh(job) {
        assertRpcSuccess(job);
        const token = job.token;
        if (!token)
            throw new Error('Subscription update did not start');
        let progress = await api.refreshProgress(token);
        assertRpcSuccess(progress);
        if (progress.running) {
            const label = text('span', 'Updating subscriptions… ');
            const cancel = button('Cancel', async () => {
                try {
                    assertRpcSuccess(await api.cancelRefresh(token));
                    label.textContent = 'Update cancelled';
                }
                catch {
                    notify('Could not cancel update', 'error');
                }
            });
            const notice = node('div', {}, [label, cancel]);
            ui.addNotification(null, notice, 'info');
            try {
                while (progress.running) {
                    label.textContent = `Updated ${progress.results.length} of ${progress.total} subscriptions `;
                    await new Promise((resolve) => window.setTimeout(resolve, 1500));
                    progress = await api.refreshProgress(token);
                    assertRpcSuccess(progress);
                }
            }
            finally {
                notice.remove();
            }
        }
        if (!Array.isArray(progress.results))
            throw new Error('Update status unavailable');
        return progress;
    }
    async function refreshOne(id) {
        const progress = await waitForRefresh(await api.refreshSubscription(id));
        if (progress.cancelled)
            return null;
        const result = progress.results[0];
        assertRpcSuccess(result);
        if (!result?.count)
            throw new Error('No servers imported');
        return {
            count: result.count,
            duplicates: result.duplicates || 0,
            errors: result.invalid || 0,
        };
    }
    function validSubscriptionId(id) {
        return typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
    }
    function newSubscriptionId() {
        return ('sub-' +
            Date.now().toString(36) +
            '-' +
            Math.random().toString(36).slice(2, 10));
    }
    const handlers = {
        load() {
            return Promise.all([
                api.status().catch(() => {
                    return {};
                }),
                api.data().catch(() => {
                    return { subscriptions: [], servers: [] };
                }),
                api.firefoxStatus().catch(() => {
                    return { available: false };
                }),
                api.firefoxLocations().catch(() => {
                    return { locations: [] };
                }),
            ]);
        },
        refreshAll() {
            const self = this;
            return Promise.all([
                api.status(),
                api.data(),
                api.firefoxStatus(),
                api.firefoxLocations(),
            ]).then((v) => {
                self.status = v[0] || {};
                if (self.status.provider) {
                    self.statusWarning = undefined;
                    self.lastRefresh = new Date().toLocaleTimeString();
                }
                self.data = v[1] || self.data;
                self.firefox = v[2] || {};
                self.locations = v[3] || self.locations;
                return self.signInId
                    ? api
                        .firefoxSignInStatus(self.signInId)
                        .then((signin) => {
                        self.signInStatus = signin;
                        self.draw();
                    })
                        .catch(() => {
                        self.draw();
                    })
                    : self.draw();
            });
        },
        perform(promise, message) {
            const self = this;
            return promise
                .then((result) => {
                assertRpcSuccess(result);
                notify(message || 'Done', 'info');
                return self.refreshAll();
            })
                .catch((error) => {
                notify(error.message || 'Operation failed', 'error');
            });
        },
        switchProvider(provider) {
            if (provider !== 'direct' &&
                !confirm('Switch the router’s LAN traffic to ' +
                    provider +
                    '? Current connections may briefly reset.')) {
                return;
            }
            void this.perform(api.setProvider(provider), provider === 'direct'
                ? 'Direct Internet selected'
                : provider + ' provider selected');
        },
        updateSubscription(sub) {
            const self = this;
            void refreshOne(sub.id)
                .then((result) => {
                if (!result)
                    return self.refreshAll();
                notify('Updated ' +
                    sub.name +
                    ': ' +
                    result.count +
                    ' servers, ' +
                    result.duplicates +
                    ' duplicates skipped', 'info');
                return self.refreshAll();
            })
                .catch((error) => notify(error.message || 'Subscription update failed', 'error'));
        },
        connectServer(server) {
            const self = this;
            function connect() {
                return api
                    .selectServer(server.id)
                    .then((result) => {
                    assertRpcSuccess(result);
                    return (self.status.provider || 'direct') === 'xray'
                        ? { result: true }
                        : api.setProvider('xray');
                })
                    .then((result) => {
                    assertRpcSuccess(result);
                    notify('Connected to ' + server.name, 'info');
                    return self.refreshAll();
                })
                    .catch((error) => {
                    notify(error.message || 'Could not connect to server', 'error');
                });
            }
            if ((this.status.provider || 'direct') !== 'xray' &&
                !confirm('Connect the router’s LAN traffic to ' + server.name + '?')) {
                return;
            }
            void connect();
        },
    };
    return {
        handlers,
        waitForRefresh,
        refreshOne,
        newSubscriptionId,
        validSubscriptionId,
        assertRpcSuccess,
    };
}
Object.defineProperty(exports, "__esModule", { value: true });
exports.createView = createView;
function providerLabel(status) {
    const job = status.refresh;
    const provider = status.provider || 'Status unavailable';
    if (job)
        return `${provider} · Updating subscriptions ${job.completed}/${job.total}`;
    const last = status.last_refresh;
    if (!last)
        return provider;
    const label = last.cancelled ? 'Update cancelled' : 'Last update';
    return `${provider} · ${label} · ${last.completed - last.failed}/${last.total} updated · ${last.failed} failed`;
}
function firefoxLabel(fx) {
    if (!fx.available)
        return 'Optional Arman VPN core not installed';
    return fx.running ? 'Core running' : 'Core stopped';
}
/** Builds the Vasle LuCI view with its loader-supplied dependencies. */
function createView({ actions, visibleServers, view, ui, poll, profile, element, components, resource, api, }) {
    const { navigation, node, text, button, input, select, field, card, routingValue, activeRoutingRule, } = components(element);
    function notify(message, type) {
        ui.addNotification(null, text('p', message), type || 'info');
    }
    const { handlers, waitForRefresh, refreshOne, newSubscriptionId, validSubscriptionId, assertRpcSuccess, } = actions(api, ui, components(element), notify);
    const methods = {
        ...handlers,
        render(values) {
            if (!document.querySelector('link[data-vasle-style]')) {
                const style = node('link', {
                    rel: 'stylesheet',
                    href: resource('view/vasle.css'),
                    'data-vasle-style': '1',
                });
                document.head.appendChild(style);
            }
            if (values[0]?.provider)
                this.lastRefresh = new Date().toLocaleTimeString();
            else
                this.statusWarning = 'Status unavailable';
            this.status = values[0] || {};
            this.data = values[1] || { subscriptions: [], servers: [] };
            this.firefox = values[2] || {};
            this.locations = values[3] || { locations: [] };
            this.tab = 'Overview';
            this.editSubscription = null;
            this.root = node('div', { class: 'vasle' });
            this.draw();
            const self = this;
            if (this.status.refresh) {
                void api
                    .refreshProgress('')
                    .then(async (job) => {
                    assertRpcSuccess(job);
                    if (job.token)
                        await waitForRefresh(job);
                    await self.refreshAll();
                })
                    .catch(() => notify('Could not resume subscription progress', 'error'));
            }
            poll.add(() => {
                return self.refreshStatus();
            }, 8);
            return this.root;
        },
        refreshStatus() {
            const self = this;
            return api
                .status()
                .then((status) => {
                if (!status?.provider)
                    throw new Error('Missing provider');
                self.statusWarning = undefined;
                self.status = status;
                if (status.selected?.id)
                    self.data.selected_server = status.selected.id;
                self.lastRefresh = new Date().toLocaleTimeString();
                if (self.statusBadge)
                    self.statusBadge.textContent = providerLabel(status);
                if (self.tab === 'Firefox VPN') {
                    const requestId = self.signInId;
                    return Promise.all([
                        api.firefoxStatus(),
                        api.firefoxLocations(),
                        self.signInId
                            ? api.firefoxSignInStatus(self.signInId)
                            : Promise.resolve(null),
                    ]).then((fx) => {
                        if (self.tab !== 'Firefox VPN' || self.signInId !== requestId)
                            return;
                        const changed = self.firefox?.available !== fx[0]?.available ||
                            self.firefox?.signed_in !== fx[0]?.signed_in ||
                            self.signInStatus?.step !== fx[2]?.step;
                        self.firefox = fx[0] || {};
                        self.locations = fx[1] || { locations: [] };
                        if (fx[2]) {
                            self.signInStatus = fx[2];
                        }
                        if (changed)
                            self.draw();
                        else if (self.firefoxStatusLine)
                            self.firefoxStatusLine.textContent = firefoxLabel(self.firefox);
                    });
                }
                if (self.tab === 'Overview') {
                    const panel = self.root?.querySelector?.('.vpn-content');
                    if (!panel)
                        self.draw();
                    else if (!panel.contains(document.activeElement))
                        panel.replaceWith(self.renderOverview());
                }
                return;
            })
                .catch(() => {
                self.statusWarning = self.lastRefresh
                    ? 'Status unavailable. Last update ' + self.lastRefresh
                    : 'Status unavailable';
                if (self.statusBadge)
                    self.statusBadge.textContent = self.statusWarning;
            });
        },
        draw() {
            const self = this;
            const nav = [
                'Overview',
                'Subscriptions',
                'Xray Servers',
                'Firefox VPN',
                'Settings',
                'Logs & Diagnostics',
            ];
            this.statusBadge = text('span', this.statusWarning || providerLabel(this.status), 'vpn-provider-pill');
            const heading = node('header', { class: 'vpn-header' }, [
                node('div', {}, [
                    text('h2', 'Vasle'),
                    text('p', 'Manage the router’s VPN providers and Xray servers', 'vpn-muted'),
                ]),
                this.statusBadge,
            ]);
            const tabs = navigation(nav, self.tab, (name) => {
                self.tab = name;
                self.draw();
                self.root.querySelector('.vpn-tab-active')?.focus();
            });
            const panel = this.renderTab();
            while (this.root.firstChild) {
                this.root.removeChild(this.root.firstChild);
            }
            this.root.appendChild(heading);
            this.root.appendChild(tabs);
            this.root.appendChild(panel);
        },
        renderTab() {
            switch (this.tab) {
                case 'Subscriptions':
                    return this.renderSubscriptions();
                case 'Xray Servers':
                    return this.renderServers();
                case 'Firefox VPN':
                    return this.renderFirefox();
                case 'Settings':
                    return this.renderSettings();
                case 'Logs & Diagnostics':
                    return this.renderDiagnostics();
                default:
                    return this.renderOverview();
            }
        },
        renderOverview() {
            const self = this;
            const s = this.status || {};
            const selected = s.selected || {};
            const online = s.provider !== 'direct' &&
                (s.provider === 'xray'
                    ? !!(s.xray &&
                        s.xray.running &&
                        s.transparent_proxy &&
                        s.transparent_proxy.running)
                    : !!(s.firefox && s.firefox.running));
            const proxyState = s.transparent_proxy?.state ||
                (s.transparent_proxy?.running ? 'active' : 'inactive');
            const uptime = s.uptime_seconds
                ? Math.floor(s.uptime_seconds / 60) + ' min'
                : '—';
            const stats = s.traffic || {};
            const server = selected.name || 'No server selected';
            const recent = s.health?.checked &&
                Math.abs(Date.now() / 1000 - s.health.checked) <= 150;
            const verified = recent && s.health?.verified;
            const degraded = online &&
                s.provider === 'xray' &&
                s.monitor &&
                recent &&
                s.health?.verified === false;
            const connection = node('div', { class: 'vpn-hero ' + (online && !degraded ? 'is-online' : '') }, [
                node('div', {}, [
                    text('div', degraded
                        ? 'Check tunnel health'
                        : online
                            ? s.provider === 'firefox'
                                ? 'Firefox VPN running'
                                : s.monitor && verified
                                    ? 'Tunnel verified'
                                    : 'Routing active'
                            : s.guard === 'armed'
                                ? 'LAN protection armed'
                                : s.provider === 'direct'
                                    ? 'Direct Internet'
                                    : 'Not connected', 'vpn-hero-status'),
                    text('div', s.provider === 'firefox'
                        ? s.firefox?.country || 'Firefox VPN'
                        : server, 'vpn-hero-server'),
                ]),
                text('span', uptime, 'vpn-uptime'),
            ]);
            const actions = node('div', { class: 'vpn-actions' }, [
                button('Connect Xray', () => {
                    self.switchProvider('xray');
                }, 'cbi-button-action'),
                button('Disconnect', () => {
                    self.switchProvider('direct');
                }, 'cbi-button-negative'),
                button('Restart Xray', () => {
                    void self.perform(api.serviceAction('restart'), 'Xray restarted');
                }),
            ]);
            const statusGrid = node('div', { class: 'vpn-stat-grid' }, [
                this.statCard('Provider', s.provider || 'direct'),
                this.statCard('Selected server', server),
                this.statCard('Public IP', s.public_ip || 'Opt in from Settings'),
                this.statCard('Server latency', selected.latency != null ? selected.latency + ' ms' : 'Not tested'),
                this.statCard('Xray service', s.xray?.running ? 'Running' : 'Stopped'),
                this.statCard('Transparent proxy', s.transparent_proxy?.running ? 'Running' : 'Stopped'),
                this.statCard('LAN protection', s.guard === 'armed'
                    ? 'Armed'
                    : s.guard === 'inactive'
                        ? 'Off'
                        : 'Unknown'),
                this.statCard('Tunnel health', !s.monitor
                    ? 'Disabled'
                    : s.provider !== 'xray'
                        ? 'Idle'
                        : s.health?.checked
                            ? !recent
                                ? 'Check overdue'
                                : s.health.status || 'Unknown'
                            : 'Waiting for first check'),
                this.statCard('WAN download', this.formatBytes(stats.download)),
                this.statCard('WAN upload', this.formatBytes(stats.upload)),
                ...(s.tunnel_stats
                    ? [
                        this.statCard('Tunnel download since Xray start', s.tunnel_traffic
                            ? this.formatBytes(s.tunnel_traffic.download)
                            : 'Unavailable'),
                        this.statCard('Tunnel upload since Xray start', s.tunnel_traffic
                            ? this.formatBytes(s.tunnel_traffic.upload)
                            : 'Unavailable'),
                    ]
                    : []),
            ]);
            const quick = card('Quick controls', [
                connection,
                actions,
                s.guard === 'armed' && proxyState !== 'active'
                    ? text('p', 'LAN protection is still armed while routing is unavailable. Disconnect to release the rules and allow direct traffic.', 'alert-message')
                    : '',
                proxyState === 'unhealthy'
                    ? text('p', 'Vasle cannot verify its firewall and routing state. Disconnect or restart was refused when cleanup could not be confirmed; check Logs & Diagnostics before changing providers.', 'alert-message')
                    : proxyState === 'transitioning'
                        ? text('p', 'A Vasle networking operation is still in progress.', 'alert-message')
                        : '',
                field('Connect automatically on router startup', select([
                    ['0', 'Disabled'],
                    ['1', 'Enabled'],
                ], s.autoconnect ? '1' : '0', {
                    change: (ev) => {
                        void self.perform(api.setAutostart(ev.target.value === '1'), 'Startup connection setting saved');
                    },
                })),
            ]);
            return node('main', { class: 'vpn-content' }, [
                quick,
                card('Router status', [statusGrid]),
            ]);
        },
        statCard(label, value) {
            return node('div', { class: 'vpn-stat' }, [
                text('span', label, 'vpn-muted'),
                text('strong', value),
            ]);
        },
        formatBytes(value) {
            let n = Number(value || 0);
            const units = ['B', 'KB', 'MB', 'GB', 'TB'];
            let i = 0;
            while (n >= 1024 && i < units.length - 1) {
                n /= 1024;
                i++;
            }
            return n.toFixed(i ? 1 : 0) + ' ' + units[i];
        },
        renderSubscriptions() {
            const self = this;
            const subs = this.data.subscriptions || [];
            const draft = this.subscriptionDraft ||
                (this.subscriptionDraft = { name: '', url: '', feed: '' });
            const name = input('Subscription name', draft.name || (this.editSubscription ? this.editSubscription.name : ''), 'text', {
                input(ev) {
                    draft.name = ev.target.value;
                },
            });
            const url = input('HTTPS subscription URL (optional for pasted feeds)', draft.url ||
                (this.editSubscription ? this.editSubscription.url || '' : ''), 'text', {
                input(ev) {
                    draft.url = ev.target.value;
                },
            });
            const feed = node('textarea', {
                class: 'vpn-input vpn-textarea',
                placeholder: 'Paste a Base64 subscription or vless:// / vmess:// links',
                input(ev) {
                    draft.feed = ev.target.value;
                },
            });
            feed.value = draft.feed || '';
            const id = this.editSubscription ? this.editSubscription.id : '';
            const save = button(this.editSubscription
                ? 'Save changes and import feed'
                : 'Add subscription and import feed', () => {
                const n = name.value.trim();
                const u = url.value.trim();
                const raw = feed.value.trim();
                const requestedId = id || newSubscriptionId();
                if (!n) {
                    return notify('Enter a subscription name', 'error');
                }
                if (!id && !u && !raw) {
                    return notify('Enter a subscription URL or paste a feed', 'error');
                }
                if (!validSubscriptionId(requestedId)) {
                    return notify('Invalid subscription ID', 'error');
                }
                const promise = api
                    .saveSubscription(requestedId, n, u, true)
                    .then((result) => {
                    assertRpcSuccess(result);
                    if (!result ||
                        typeof result !== 'object' ||
                        result.result !== true) {
                        throw new Error('The router could not save this subscription');
                    }
                    if (result && result.id && !validSubscriptionId(result.id)) {
                        throw new Error('The router returned an invalid subscription ID');
                    }
                    const savedId = (result && result.id) || requestedId;
                    if (raw) {
                        const parsed = profile.parseSubscription(raw);
                        return api
                            .replaceServers(savedId, parsed.servers)
                            .then((updated) => {
                            assertRpcSuccess(updated);
                            return {
                                count: parsed.servers.length,
                                duplicates: parsed.duplicates,
                                errors: parsed.errors.length,
                            };
                        });
                    }
                    return refreshOne(savedId);
                })
                    .then((result) => {
                    if (!result)
                        return self.refreshAll();
                    self.editSubscription = null;
                    self.subscriptionDraft = { name: '', url: '', feed: '' };
                    notify('Imported ' +
                        result.count +
                        ' servers; skipped ' +
                        result.duplicates +
                        ' duplicates and ' +
                        result.errors +
                        ' invalid entries', 'info');
                    return self.refreshAll();
                })
                    .catch((error) => {
                    notify(error.message || 'Subscription import failed', 'error');
                });
                return promise;
            }, 'cbi-button-action');
            const list = subs.map((sub) => {
                return node('div', { class: 'vpn-list-row' }, [
                    node('div', {}, [
                        text('strong', sub.name),
                        text('small', (sub.server_count || 0) +
                            ' servers · ' +
                            (sub.has_url ? 'URL saved' : 'local feed'), 'vpn-muted'),
                    ]),
                    button('Edit', () => {
                        self.editSubscription = sub;
                        self.subscriptionDraft = {
                            name: sub.name,
                            url: sub.url || '',
                            feed: '',
                        };
                        self.draw();
                    }),
                    button('Update', () => {
                        self.updateSubscription(sub);
                    }),
                    button('Delete', () => {
                        if (confirm('Delete this subscription and its servers?')) {
                            void self.perform(api.deleteSubscription(sub.id), 'Subscription deleted');
                        }
                    }, 'cbi-button-negative'),
                ]);
            });
            return node('main', { class: 'vpn-content' }, [
                card('Add or edit a subscription', [
                    this.editSubscription
                        ? text('p', 'Editing: ' + this.editSubscription.name, 'vpn-muted')
                        : '',
                    field('Name', name),
                    field('Subscription URL', url),
                    field('Feed contents', feed),
                    save,
                    this.editSubscription
                        ? button('Cancel editing', () => {
                            self.editSubscription = null;
                            self.subscriptionDraft = { name: '', url: '', feed: '' };
                            self.draw();
                        })
                        : '',
                ]),
                card('Saved subscriptions', list.length
                    ? list
                    : [
                        text('p', 'No subscriptions yet. Add a URL or paste a feed above.', 'vpn-muted'),
                    ], button('Update all online subscriptions', () => {
                    api
                        .refreshAll()
                        .then(waitForRefresh)
                        .then((result) => {
                        assertRpcSuccess(result);
                        if (result.cancelled)
                            return self.refreshAll();
                        const failures = (result.results || []).filter((item) => {
                            return item.error;
                        }).length;
                        notify('Updated ' +
                            ((result.results || []).length - failures) +
                            ' subscriptions; ' +
                            failures +
                            ' failed', failures ? 'error' : 'info');
                        return self.refreshAll();
                    })
                        .catch((e) => {
                        notify(e.message || 'Subscription update failed', 'error');
                    });
                })),
            ]);
        },
        renderServers() {
            const self = this;
            const servers = (this.data.servers || []).slice();
            const filters = (this.serverFilters ?? (this.serverFilters = {
                search: '',
                sort: 'name',
                subscription: '',
                favorites: '',
            }));
            const subscriptions = this.data.subscriptions || [];
            if (!subscriptions.some((s) => s.id === filters.subscription))
                filters.subscription = '';
            const search = input('Name, protocol, address or transport', filters.search, 'search');
            const subscription = select([
                ['', 'All subscriptions'],
                ...subscriptions.map((s) => [s.id, s.name]),
            ], filters.subscription, { 'aria-label': 'Subscription' });
            const favorites = select([
                ['', 'All servers'],
                ['only', 'Favorites only'],
            ], filters.favorites, { 'aria-label': 'Favorites' });
            const sort = select([
                ['name', 'Name'],
                ['latency', 'Latency'],
                ['protocol', 'Protocol'],
            ], filters.sort, { 'aria-label': 'Sort servers' });
            const visible = () => visibleServers(servers, filters);
            function filterRows() {
                const rows = visible();
                if (!rows.length)
                    return [
                        node('tr', {}, [node('td', { colspan: 7 }, ['No matching servers'])]),
                    ];
                return rows.map((server) => {
                    const selected = self.data.selected_server === server.id;
                    const sub = (self.data.subscriptions || []).find((item) => {
                        return item.id === server.subscription_id;
                    });
                    return node('tr', {}, [
                        node('td', {}, [
                            text('strong', server.name),
                            text('small', server.address + ':' + server.port, 'vpn-muted'),
                        ]),
                        text('td', (server.protocol || '').toUpperCase()),
                        text('td', sub ? sub.name : '—'),
                        text('td', server.network + ' · ' + server.security),
                        text('td', server.latency != null ? server.latency + ' ms' : '—'),
                        text('td', server.availability || 'Unknown'),
                        node('td', { class: 'vpn-row-actions' }, [
                            button(selected ? 'Selected' : 'Connect', () => {
                                self.connectServer(server);
                            }, selected ? '' : 'cbi-button-action'),
                            button(server.favorite ? '★' : '☆', () => {
                                void self.perform(api.setFavorite(server.id, !server.favorite), 'Favorite updated');
                            }, '', {
                                'aria-label': 'Favorite ' + server.name,
                                'aria-pressed': String(!!server.favorite),
                            }),
                            button('Test', () => {
                                void self.perform(api.testLatency(server.id), 'Latency test finished');
                            }),
                        ]),
                    ]);
                });
            }
            const table = node('div', { class: 'vpn-table-wrap' }, [
                node('table', { class: 'table vpn-table' }, [
                    node('thead', {}, [
                        node('tr', {}, [
                            'Server',
                            'Protocol',
                            'Subscription',
                            'Transport / security',
                            'Latency',
                            'Availability',
                            'Actions',
                        ].map((h) => {
                            return text('th', h);
                        })),
                    ]),
                    node('tbody', {}, filterRows()),
                ]),
            ]);
            function update() {
                Object.assign(filters, {
                    search: search.value,
                    sort: sort.value,
                    subscription: subscription.value,
                    favorites: favorites.value,
                });
                const tbody = table.querySelector('tbody');
                if (!tbody) {
                    return;
                }
                while (tbody.firstChild) {
                    tbody.removeChild(tbody.firstChild);
                }
                filterRows().forEach((row) => {
                    tbody.appendChild(row);
                });
            }
            search.addEventListener('input', update);
            sort.addEventListener('change', update);
            subscription.addEventListener('change', update);
            favorites.addEventListener('change', update);
            const testAll = button('Ping visible servers', () => {
                const queue = visible();
                let active = 0;
                let finished = 0;
                if (!queue.length) {
                    return notify('No servers to test', 'info');
                }
                function next() {
                    if (!queue.length) {
                        if (!active) {
                            self
                                .refreshAll()
                                .then(() => {
                                notify('Tested ' + finished + ' servers', 'info');
                            })
                                .catch(() => notify('Could not refresh server results', 'error'));
                        }
                        return;
                    }
                    const server = queue.shift();
                    if (!server) {
                        return;
                    }
                    active++;
                    api
                        .testLatency(server.id)
                        .catch(() => { })
                        .finally(() => {
                        active--;
                        finished++;
                        next();
                    });
                }
                for (let i = 0; i < Math.min(3, queue.length); i++) {
                    next();
                }
            });
            const fastest = button('Connect lowest ping in view', () => {
                const queue = visible();
                const total = queue.length;
                let active = 0;
                const results = [];
                let done = 0;
                if (!queue.length) {
                    return notify('No servers to test', 'info');
                }
                function next() {
                    if (!queue.length) {
                        if (!active && done === total) {
                            results.sort((a, b) => {
                                return a.latency - b.latency;
                            });
                            if (!results.length) {
                                return notify('No server responded to ping', 'error');
                            }
                            self.connectServer(results[0]);
                        }
                        return;
                    }
                    const server = queue.shift();
                    if (!server) {
                        return;
                    }
                    active++;
                    done++;
                    api
                        .testLatency(server.id)
                        .then((r) => {
                        if (r && r.latency != null) {
                            results.push({
                                id: server.id,
                                name: server.name,
                                latency: r.latency,
                            });
                        }
                    })
                        .catch(() => { })
                        .finally(() => {
                        active--;
                        next();
                    });
                }
                for (let i = 0; i < Math.min(3, queue.length); i++) {
                    next();
                }
            });
            return node('main', { class: 'vpn-content' }, [
                card('Xray servers', [
                    node('div', { class: 'vpn-filters' }, [
                        field('Search', search),
                        field('Subscription', subscription),
                        field('Favorites', favorites),
                        field('Sort by', sort),
                    ]),
                    node('div', { class: 'vpn-actions' }, [testAll, fastest]),
                    table,
                ]),
                this.renderManualServerCard(),
            ]);
        },
        renderManualServerCard() {
            const self = this;
            const protocol = select([
                ['vless', 'VLESS'],
                ['vmess', 'VMess'],
            ], 'vless');
            const name = input('Name');
            const address = input('Server address');
            const port = input('Port', '443', 'number');
            const userId = input('UUID / ID');
            const network = select([
                ['tcp', 'TCP'],
                ['ws', 'WebSocket'],
                ['grpc', 'gRPC'],
                ['httpupgrade', 'HTTPUpgrade'],
                ['http', 'HTTP/2'],
            ], 'tcp');
            const security = select([
                ['tls', 'TLS'],
                ['reality', 'REALITY'],
                ['none', 'None'],
            ], 'tls');
            const serverName = input('TLS server name / SNI');
            const publicKey = input('REALITY public key (if used)');
            const flow = input('VLESS flow (optional)');
            const host = input('WebSocket host / authority (optional)');
            const path = input('Path (optional)', '/');
            const serviceName = input('gRPC service name (optional)');
            return card('Add a manual server or import a link', [
                field('Protocol', protocol),
                field('Name', name),
                field('Address', address),
                field('Port', port),
                field('UUID / ID', userId),
                field('Transport', network),
                field('Security', security),
                field('TLS server name', serverName),
                field('REALITY public key', publicKey),
                field('VLESS flow', flow),
                field('WebSocket host', host),
                field('Path', path),
                field('gRPC service name', serviceName),
                button('Add manual server', () => {
                    try {
                        const server = profile.normalizeManual({
                            protocol: protocol.value,
                            name: name.value,
                            address: address.value,
                            port: port.value,
                            userId: userId.value,
                            network: network.value,
                            security: security.value,
                            serverName: serverName.value,
                            publicKey: publicKey.value,
                            flow: flow.value,
                            host: host.value,
                            path: path.value,
                            serviceName: serviceName.value,
                        });
                        void self.perform(api.addManualServer(server), 'Manual server saved');
                    }
                    catch (error) {
                        notify(error instanceof Error ? error.message : String(error), 'error');
                    }
                }, 'cbi-button-action'),
                text('p', 'Manual profiles stay on the router. Import subscription links from the Subscriptions page.', 'vpn-muted'),
            ]);
        },
        renderFirefox() {
            const self = this;
            const fx = this.firefox || {};
            const locations = Array.isArray(this.locations.locations)
                ? this.locations.locations
                : [];
            const locationOptions = [['fastest', 'Fastest location']].concat(locations
                .map((x) => {
                return [
                    x.country_code || x.code || '',
                    (x.country_name || x.name || x.country_code || x.code || '') +
                        (x.city_name ? ' · ' + x.city_name : ''),
                ];
            })
                .filter((x) => {
                return x[0];
            }));
            const location = select(locationOptions, 'fastest');
            const email = input('Firefox Account email', '', 'email');
            const password = input('Firefox Account password', '', 'password', {
                autocomplete: 'new-password',
            });
            this.firefoxStatusLine = text('p', firefoxLabel(fx), 'vpn-status-line');
            const body = [
                this.firefoxStatusLine,
                text('p', fx.message ||
                    fx.error ||
                    'The Arman core provides the Firefox VPN proxy and account session.', 'vpn-muted'),
            ];
            if (!fx.available) {
                body.push(text('p', 'Install and configure the optional Arman VPN core separately before using Firefox VPN.', 'vpn-muted'));
            }
            (fx.accounts || []).forEach((account) => {
                body.push(text('p', account.email + (account.status ? ' · ' + account.status : ''), 'vpn-muted'));
            });
            if (fx.available) {
                body.push(node('div', { class: 'vpn-actions' }, [
                    button('Connect Firefox VPN', () => {
                        self.switchProvider('firefox');
                    }, 'cbi-button-action'),
                    button('Disconnect Firefox VPN', () => {
                        void self.perform(api.firefoxPower(false), 'Firefox VPN disconnected');
                    }),
                ]));
            }
            body.push(field('Country / location', location));
            body.push(button('Select location', () => {
                void self.perform(api.firefoxSelectLocation(location.value), 'Firefox VPN location updated');
            }));
            body.push(text('p', 'Firefox VPN integration is optional. The core runs a local SOCKS5 proxy on port 10810; this panel does not install it or expose it to WAN.', 'vpn-muted'));
            if (fx.available && !fx.signed_in) {
                body.push(node('div', { class: 'vpn-form-grid' }, [
                    field('Firefox Account email', email),
                    field('Password', password),
                    button('Sign in', () => {
                        api
                            .firefoxSignIn(email.value, password.value)
                            .then((result) => {
                            assertRpcSuccess(result);
                            self.signInId = result.id || result.signin_id || '';
                            self.signInStatus = result;
                            password.value = '';
                            if (!self.signInId) {
                                notify(result.message || 'Sign-in request submitted', 'info');
                            }
                            return self.refreshAll();
                        })
                            .catch((e) => {
                            password.value = '';
                            notify(e.message || 'Sign-in failed', 'error');
                        });
                    }, 'cbi-button-action'),
                ]));
            }
            const signInId = this.signInId;
            if (this.signInStatus && signInId) {
                const answer = input(this.signInStatus.message || 'Verification code', '', 'text');
                body.push(card('Sign-in verification', [
                    text('p', this.signInStatus.message ||
                        this.signInStatus.step ||
                        'Complete the requested verification.'),
                    this.signInStatus.error
                        ? text('p', this.signInStatus.error, 'alert-message')
                        : '',
                    this.signInStatus.step &&
                        this.signInStatus.step !== 'done' &&
                        this.signInStatus.step !== 'failed'
                        ? field('Verification response', answer)
                        : '',
                    this.signInStatus.step &&
                        this.signInStatus.step !== 'done' &&
                        this.signInStatus.step !== 'failed'
                        ? button('Submit response', () => {
                            void self.perform(api.firefoxSignInAnswer(signInId, answer.value), 'Verification response submitted');
                        })
                        : '',
                ]));
                if (this.signInStatus.step === 'done' ||
                    this.signInStatus.step === 'failed' ||
                    this.signInStatus.step === 'cancelled') {
                    this.signInId = null;
                }
            }
            return node('main', { class: 'vpn-content' }, [card('Firefox VPN', body)]);
        },
        renderSettings() {
            const self = this;
            const s = this.status || {};
            const provider = select([
                ['direct', 'Direct Internet'],
                ['xray', 'Xray'],
                ['firefox', 'Firefox VPN'],
            ], s.provider || 'direct');
            const auto = select([
                ['0', 'Disabled'],
                ['1', 'Enabled'],
            ], s.autoconnect ? '1' : '0');
            const toggle = (enabled) => select([
                ['0', 'Disabled'],
                ['1', 'Enabled'],
            ], enabled ? '1' : '0');
            const strictDns = toggle(s.strict_dns);
            const killSwitch = toggle(s.kill_switch);
            const monitor = toggle(s.monitor);
            const tunnelStats = toggle(s.tunnel_stats);
            const fallback = select([
                ['', 'Restart only'],
                ...(this.data.servers || []).map((server) => [
                    server.id,
                    server.name,
                ]),
            ], s.fallback || '');
            const routerProxy = select([
                ['0', 'Disabled'],
                ['1', 'Enabled'],
            ], s.proxy_router ? '1' : '0');
            const publicIp = select([
                ['0', 'Disabled'],
                ['1', 'Enabled'],
            ], s.public_ip_enabled ? '1' : '0');
            const autoUpdate = select([
                ['0', 'Disabled'],
                ['1', 'Enabled'],
            ], s.auto_update ? '1' : '0');
            const updateHours = select([
                ['1', 'Every hour'],
                ['3', 'Every 3 hours'],
                ['6', 'Every 6 hours'],
                ['12', 'Every 12 hours'],
                ['24', 'Daily'],
            ], String(s.refresh_hours || 6));
            return node('main', { class: 'vpn-content' }, [
                card('Provider and startup', [
                    field('Active provider', provider),
                    button('Apply provider', () => {
                        const value = provider.value;
                        if (value === 'direct' ||
                            value === 'xray' ||
                            value === 'firefox') {
                            self.switchProvider(value);
                        }
                    }, 'cbi-button-action'),
                    field('Connect provider on router startup', auto),
                    button('Save startup setting', () => {
                        void self.perform(api.setAutostart(auto.value === '1'), 'Startup setting saved');
                    }),
                    text('p', 'Only one provider is active at a time. Selecting a provider changes the router’s LAN routing.', 'vpn-muted'),
                ]),
                card('LAN protection and recovery', [
                    text('p', 'Disconnect before changing these settings. Protection starts when Vasle activates routing and ends on explicit disconnect.', 'vpn-muted'),
                    field('LAN kill switch', killSwitch),
                    text('p', 'Blocks direct forwarding to public addresses from the configured LAN, including during Xray failures. Router traffic, private destinations and traffic before activation are outside its scope.', 'vpn-muted'),
                    field('Strict LAN DNS', strictDns),
                    text('p', 'Configure public DNS addresses on clients first. TCP and UDP port 53 go through Xray. Queries to the router and private resolvers are blocked. Local names may stop resolving.', 'vpn-muted'),
                    field('Monitor Xray and recover', monitor),
                    text('p', 'Checks up to two HTTPS destinations through the proxy every minute. After three failed rounds Vasle tries the fallback or restarts Xray. Recovery attempts are five minutes apart.', 'vpn-muted'),
                    field('Fallback server', fallback),
                    button('Save protection settings', () => {
                        if (strictDns.value === '1' &&
                            !s.strict_dns &&
                            !confirm('Clients using the router for DNS will lose name resolution. Have you configured public DNS on your clients?'))
                            return;
                        void self.perform(api.setProtection(strictDns.value === '1', killSwitch.value === '1', monitor.value === '1', fallback.value), 'Protection settings saved');
                    }),
                ]),
                card('Tunnel traffic', [
                    field('Count Xray proxy traffic', tunnelStats),
                    text('p', 'Change while disconnected. On the next connection, local processes can read Xray statistics on 127.0.0.1:19095. Counters reset when Xray restarts.', 'vpn-muted'),
                    button('Save tunnel counters', () => self.perform(api.setTunnelStats(tunnelStats.value === '1'), 'Tunnel counter setting saved')),
                ]),
                card('Router traffic', [
                    field('Route router traffic through Xray', routerProxy),
                    button('Save & apply router traffic', () => {
                        void self.perform(api.setRouterProxy(routerProxy.value === '1'), 'Router traffic setting saved.');
                    }),
                    text('p', 'Applies immediately when connected or at the next connection. Proxies outbound TCP and UDP from the router. Local traffic, DNS on port 53, and replies to incoming connections stay direct.', 'vpn-muted'),
                ]),
                card('Public IP lookup', [
                    field('Display public IP', publicIp),
                    button('Save public IP setting', () => {
                        if (publicIp.value === '1' &&
                            !confirm('This sends a request to checkip.amazonaws.com to read the router’s public IP. Continue?')) {
                            return;
                        }
                        void self.perform(api.setPublicIp(publicIp.value === '1'), 'Public IP setting saved');
                    }),
                    text('p', 'The lookup stays disabled until you enable it here.', 'vpn-muted'),
                ]),
                card('Subscription update schedule', [
                    field('Refresh subscriptions automatically', autoUpdate),
                    field('Subscription refresh interval', updateHours),
                    button('Save subscription schedule', () => {
                        void self.perform(api.setAutoUpdate(autoUpdate.value === '1', Number(updateHours.value)), 'Subscription schedule saved');
                    }),
                    text('p', 'When enabled, the router periodically downloads saved HTTPS subscription URLs. Local pasted feeds are not refreshed.', 'vpn-muted'),
                ]),
                this.renderXrayOptions(),
            ]);
        },
        renderXrayOptions() {
            const self = this;
            const stored = this.data.xray_options || {
                dns: { mode: 'current', servers: [], queryStrategy: 'current' },
                routing: { domainStrategy: 'current', rules: [] },
            };
            const draft = this.xrayOptionsDraft ||
                (this.xrayOptionsDraft = {
                    dns: {
                        mode: stored.dns?.mode || 'current',
                        servers: Array.isArray(stored.dns?.servers)
                            ? stored.dns.servers.join('\n')
                            : '',
                        queryStrategy: stored.dns?.queryStrategy || 'current',
                    },
                    routing: {
                        domainStrategy: stored.routing?.domainStrategy || 'current',
                        rules: Array.isArray(stored.routing?.rules)
                            ? stored.routing.rules.map((rule) => ({ ...rule }))
                            : [],
                    },
                });
            let dnsServers;
            const dnsMode = select([
                ['current', 'Keep current Xray DNS servers'],
                ['udp', 'UDP DNS'],
                ['tcp', 'TCP DNS'],
                ['tcp-local', 'TCP DNS (direct/local)'],
                ['doh', 'DNS over HTTPS (DoH)'],
                ['doh-local', 'DoH (direct/local)'],
                ['doq-local', 'DNS over QUIC (direct/local)'],
            ], draft.dns.mode, {
                change: (ev) => {
                    draft.dns.mode = ev.target.value;
                    if (dnsServers) {
                        dnsServers.disabled = ev.target.value === 'current';
                        dnsServers.placeholder =
                            ev.target.value.indexOf('doh') === 0
                                ? 'https://dns.google/dns-query'
                                : '1.1.1.1\n8.8.8.8';
                    }
                },
            });
            const dnsServerAttrs = {
                class: 'vpn-input vpn-textarea',
                rows: 4,
                placeholder: draft.dns.mode.indexOf('doh') === 0
                    ? 'https://dns.google/dns-query'
                    : '1.1.1.1\n8.8.8.8',
                input(ev) {
                    draft.dns.servers = ev.target.value;
                },
            };
            if (draft.dns.mode === 'current') {
                dnsServerAttrs.disabled = true;
            }
            dnsServers = node('textarea', dnsServerAttrs, [draft.dns.servers || '']);
            const queryStrategy = select([
                ['current', 'Keep current strategy'],
                ['UseIP', 'IPv4 and IPv6'],
                ['UseIPv4', 'IPv4 only'],
                ['UseIPv6', 'IPv6 only'],
                ['UseSystem', 'Follow system gateways'],
            ], draft.dns.queryStrategy, {
                change: (ev) => {
                    draft.dns.queryStrategy = ev.target.value;
                },
            });
            const domainStrategy = select([
                ['current', 'Keep current strategy'],
                ['AsIs', 'Match domain names only'],
                ['IPIfNonMatch', 'Resolve if no domain rule matches'],
                ['IPOnDemand', 'Resolve when an IP rule is reached'],
            ], draft.routing.domainStrategy, {
                change: (ev) => {
                    draft.routing.domainStrategy = ev.target.value;
                },
            });
            const tags = this.data.outbound_tags || [];
            const activeRouting = this.data.active_routing || {
                domainStrategy: 'AsIs',
                rules: [],
            };
            const activeRules = Array.isArray(activeRouting.rules)
                ? activeRouting.rules
                : [];
            const activeRuleRows = activeRules.map((rule, index) => {
                const action = rule.editable && rule.baselineIndex != null
                    ? button('Edit', () => {
                        self.xrayRoutingRuleDraft = {
                            index: rule.baselineIndex ?? index,
                            domain: routingValue(rule.domain || []),
                            ip: routingValue(rule.ip || []),
                            port: routingValue(rule.port || ''),
                            network: routingValue(rule.network || ''),
                            protocol: routingValue(rule.protocol || []),
                            inboundTag: routingValue(rule.inboundTag || []),
                            outboundTag: rule.outboundTag || '',
                        };
                        self.draw();
                    }, 'cbi-button')
                    : text('span', rule.protected ? 'Protected' : 'Read-only', 'vpn-muted');
                const editor = self.xrayRoutingRuleDraft &&
                    self.xrayRoutingRuleDraft.index === rule.baselineIndex
                    ? self.renderXrayRoutingRuleEditor()
                    : null;
                return activeRoutingRule(rule, index, action, editor);
            });
            const ruleRows = draft.routing.rules.map((rule, index) => {
                let choices = tags.map((tag) => {
                    return [tag, tag];
                });
                if (rule.outboundTag && !tags.includes(rule.outboundTag)) {
                    choices.push([
                        rule.outboundTag,
                        rule.outboundTag + ' (not in current config)',
                    ]);
                }
                if (!choices.length) {
                    choices = [['', 'No Xray outbounds found']];
                }
                const action = select(choices, rule.outboundTag, {
                    change: (ev) => {
                        rule.outboundTag = ev.target.value;
                    },
                });
                const network = select([
                    ['', 'Any network'],
                    ['tcp', 'TCP'],
                    ['udp', 'UDP'],
                    ['tcp,udp', 'TCP and UDP'],
                ], rule.network || '', {
                    change: (ev) => {
                        rule.network = ev.target.value;
                    },
                });
                return node('section', { class: 'vpn-rule-row' }, [
                    node('div', { class: 'vpn-rule-title' }, [
                        text('strong', 'Rule ' + (index + 1)),
                    ]),
                    field('Domains (comma-separated)', input('geosite:cn, domain:example.com', rule.domain || '', 'text', {
                        input: (ev) => {
                            rule.domain = ev.target.value;
                        },
                    })),
                    field('IPs / CIDRs (comma-separated)', input('geoip:ir, 192.0.2.0/24', rule.ip || '', 'text', {
                        input: (ev) => {
                            rule.ip = ev.target.value;
                        },
                    })),
                    field('Ports / ranges', input('80,443,1000-2000', rule.port || '', 'text', {
                        input: (ev) => {
                            rule.port = ev.target.value;
                        },
                    })),
                    field('Network', network),
                    field('Send matching traffic to', action),
                    node('div', { class: 'vpn-actions vpn-rule-actions' }, [
                        button('↑', () => {
                            if (index > 0) {
                                draft.routing.rules.splice(index, 1);
                                draft.routing.rules.splice(index - 1, 0, rule);
                                self.draw();
                            }
                        }, '', { title: 'Move rule up', disabled: index === 0 }),
                        button('↓', () => {
                            if (index < draft.routing.rules.length - 1) {
                                draft.routing.rules.splice(index, 1);
                                draft.routing.rules.splice(index + 1, 0, rule);
                                self.draw();
                            }
                        }, '', {
                            title: 'Move rule down',
                            disabled: index === draft.routing.rules.length - 1,
                        }),
                        button('Remove', () => {
                            draft.routing.rules.splice(index, 1);
                            self.draw();
                        }, 'cbi-button-negative'),
                    ]),
                ]);
            });
            const save = button('Apply DNS and routing settings', () => {
                if (self.status.xray?.running &&
                    !confirm('Applying these settings restarts Xray. VPN connections may briefly drop. Continue?')) {
                    return;
                }
                const options = {
                    dns: {
                        mode: dnsMode.value,
                        servers: dnsServers.value,
                        queryStrategy: queryStrategy.value,
                    },
                    routing: {
                        domainStrategy: domainStrategy.value,
                        rules: draft.routing.rules,
                    },
                };
                api
                    .saveXrayOptions(options)
                    .then((result) => {
                    assertRpcSuccess(result);
                    self.xrayOptionsDraft = null;
                    notify(result.restarted
                        ? 'DNS and routing saved; Xray restarted'
                        : 'DNS and routing saved', 'info');
                    return self.refreshAll();
                })
                    .catch((error) => {
                    notify(error.message || 'Could not save Xray settings', 'error');
                });
            }, 'cbi-button-action');
            const reset = button('Restore existing Xray DNS and routing', () => {
                if (self.status.xray?.running &&
                    !confirm('Restoring the original Xray DNS and routing restarts Xray. Continue?')) {
                    return;
                }
                const options = {
                    dns: { mode: 'current', servers: '', queryStrategy: 'current' },
                    routing: {
                        domainStrategy: 'current',
                        rules: [],
                        restoreBaseline: true,
                    },
                };
                self.xrayOptionsDraft = null;
                void self.perform(api.saveXrayOptions(options), 'Existing Xray DNS and routing restored');
            });
            return card('Xray DNS and routing', [
                text('p', 'Enter one DNS server per line. UDP/TCP and DoQ accept an IP or hostname with an optional port; DoH requires an HTTPS URL. The direct/local modes bypass Xray routing and use the router’s WAN path.', 'vpn-muted'),
                field('DNS transport', dnsMode),
                field('DNS servers', dnsServers),
                field('Address query strategy', queryStrategy),
                field('Domain matching strategy', domainStrategy),
                text('p', 'Vasle rules are checked from top to bottom. Keep one or more match fields empty to match only the fields you enter. For domain-based IP matching, use IPIfNonMatch or IPOnDemand. DNS interception and private-network bypass rules remain protected.', 'vpn-muted'),
                node('div', { class: 'vpn-rule-list' }, ruleRows.length
                    ? ruleRows
                    : [text('p', 'No additional Vasle rules.', 'vpn-muted')]),
                node('section', { class: 'vpn-active-routing' }, [
                    text('h4', 'Active Xray rules'),
                    text('p', 'Rules are checked in order. Edit changes the selected existing rule and restarts Xray after validation. DNS interception and private-network bypass rules are protected.', 'vpn-muted'),
                    text('p', 'Domain strategy: ' + (activeRouting.domainStrategy || 'AsIs'), 'vpn-muted'),
                    node('div', { class: 'vpn-active-rule-list' }, activeRules.length
                        ? activeRuleRows
                        : [text('p', 'No active Xray routing rules.', 'vpn-muted')]),
                ]),
                button('Add routing rule', () => {
                    const target = tags.includes('proxy') ? 'proxy' : tags[0] || '';
                    draft.routing.rules.push({
                        domain: '',
                        ip: '',
                        port: '',
                        network: '',
                        outboundTag: target,
                    });
                    self.draw();
                }),
                node('div', { class: 'vpn-actions' }, [save, reset]),
                text('p', 'Supported DNS transports: UDP, TCP, DoH, and local DoQ. DNS-over-TLS is not exposed by this Xray DNS configuration. Use the installed Xray outbounds as routing targets.', 'vpn-muted'),
            ]);
        },
        renderXrayRoutingRuleEditor() {
            const self = this;
            const draft = this.xrayRoutingRuleDraft;
            const tags = this.data.outbound_tags || [];
            if (!draft) {
                return node('div');
            }
            let choices = tags.map((tag) => {
                return [tag, tag];
            });
            if (draft.outboundTag && !tags.includes(draft.outboundTag)) {
                choices.push([
                    draft.outboundTag,
                    draft.outboundTag + ' (not in current config)',
                ]);
            }
            const outbound = select(choices, draft.outboundTag, {
                change: (ev) => {
                    draft.outboundTag = ev.target.value;
                },
            });
            const network = select([
                ['', 'Any network'],
                ['tcp', 'TCP'],
                ['udp', 'UDP'],
                ['tcp,udp', 'TCP and UDP'],
            ], draft.network, {
                change: (ev) => {
                    draft.network = ev.target.value;
                },
            });
            return node('div', { class: 'vpn-active-rule-editor' }, [
                text('p', 'Edit this existing rule. Other Xray fields are kept as they are.', 'vpn-muted'),
                field('Domains (comma-separated)', input('domain:example.com, regexp:.*\\.ir$', draft.domain, 'text', {
                    input: (ev) => {
                        draft.domain = ev.target.value;
                    },
                })),
                field('IPs / CIDRs (comma-separated)', input('geoip:ir, 192.0.2.0/24', draft.ip, 'text', {
                    input: (ev) => {
                        draft.ip = ev.target.value;
                    },
                })),
                field('Ports / ranges', input('80,443,1000-2000', draft.port, 'text', {
                    input: (ev) => {
                        draft.port = ev.target.value;
                    },
                })),
                field('Network', network),
                field('Protocols (comma-separated)', input('bittorrent', draft.protocol, 'text', {
                    input: (ev) => {
                        draft.protocol = ev.target.value;
                    },
                })),
                field('Inbound tags (comma-separated)', input('transparent', draft.inboundTag, 'text', {
                    input: (ev) => {
                        draft.inboundTag = ev.target.value;
                    },
                })),
                field('Send matching traffic to', outbound),
                node('div', { class: 'vpn-actions' }, [
                    button('Save rule', () => {
                        if (self.status.xray?.running &&
                            !confirm('Saving this rule restarts Xray. VPN connections may briefly drop. Continue?')) {
                            return;
                        }
                        const rule = {
                            domain: draft.domain,
                            ip: draft.ip,
                            port: draft.port,
                            network: draft.network,
                            protocol: draft.protocol,
                            inboundTag: draft.inboundTag,
                            outboundTag: draft.outboundTag,
                        };
                        api
                            .saveXrayRoutingRule(draft.index, rule)
                            .then((result) => {
                            assertRpcSuccess(result);
                            self.xrayRoutingRuleDraft = null;
                            notify(result.restarted
                                ? 'Xray rule saved; Xray restarted'
                                : 'Xray rule saved', 'info');
                            return self.refreshAll();
                        })
                            .catch((error) => {
                            notify(error.message || 'Could not save Xray rule', 'error');
                        });
                    }, 'cbi-button-action'),
                    button('Cancel', () => {
                        self.xrayRoutingRuleDraft = null;
                        self.draw();
                    }),
                ]),
            ]);
        },
        renderDiagnostics() {
            const self = this;
            const diag = this.diagnosticResult || {};
            const logText = this.logResult && this.logResult.lines
                ? this.logResult.lines.join('\n')
                : '';
            return node('main', { class: 'vpn-content' }, [
                card('Service health and connectivity', [
                    button('Run DNS and service checks', () => {
                        api
                            .diagnostics()
                            .then((result) => {
                            assertRpcSuccess(result);
                            self.diagnosticResult = result;
                            self.draw();
                        })
                            .catch((e) => {
                            notify(e.message, 'error');
                        });
                    }, 'cbi-button-action'),
                    button('Test internet connection', () => {
                        api
                            .internetTest()
                            .then((result) => {
                            assertRpcSuccess(result);
                            notify(result.detail +
                                ' (' +
                                result.http_status +
                                ', ' +
                                result.seconds +
                                ' s)', result.ok ? 'info' : 'error');
                        })
                            .catch((e) => {
                            notify(e.message, 'error');
                        });
                    }),
                    diag.dns
                        ? text('p', 'DNS: ' +
                            (diag.dns.ok ? 'OK' : 'Failed') +
                            ' · ' +
                            diag.dns.summary)
                        : text('p', 'Run checks to inspect DNS, Xray, transparent proxy, and optional Firefox VPN.'),
                    diag.dns
                        ? node('div', { class: 'vpn-stat-grid' }, [
                            this.statCard('Xray service', diag.xray ? 'Running' : 'Stopped'),
                            this.statCard('Traffic interception', diag.transparent_proxy ? 'Active' : 'Inactive'),
                            this.statCard('Firefox VPN core', diag.firefox ? 'Running' : 'Stopped or unavailable'),
                        ])
                        : '',
                ]),
                card('Redacted service logs', [
                    button('Load logs', () => {
                        api
                            .logs()
                            .then((result) => {
                            assertRpcSuccess(result);
                            self.logResult = result;
                            self.draw();
                        })
                            .catch(() => notify('Could not load service logs', 'error'));
                    }),
                    button('Hide displayed logs', () => {
                        self.logResult = undefined;
                        self.draw();
                    }),
                    node('pre', { class: 'vpn-log' }, [logText || 'No logs loaded.']),
                ]),
                card('Support information', [
                    text('p', 'Xray, transparent proxy, and Arman VPN log entries are redacted before display. Authentication tokens, subscription URLs, and UUIDs are hidden.'),
                ]),
            ]);
        },
    };
    return view.extend(methods);
}

return exports.createView({actions: exports.createActions, visibleServers: exports.visibleServers, components: exports.createComponents, view, ui, poll, profile, element: E, resource: (name) => L.resource(name), api: exports.createApi(rpc)});
}
