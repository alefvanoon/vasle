import type {createActions} from './actions';
import type {Attributes, CreateElement, createComponents} from './components';
import type {ManualProfile, ServerProfile} from './profile';
import type {ServerFilters, visibleServers} from './servers';
import type {
  createApi,
  ExistingRoutingRule,
  FirefoxLocations,
  Provider,
  RouterData,
  RouterStatus,
  ServerSummary,
  SignInStatus,
  Subscription,
  XrayOptions,
} from './rpc';

type LoadValues = [RouterStatus, RouterData, FirefoxStatus, FirefoxLocations];
type Api = ReturnType<typeof createApi>;
type FirefoxStatus = Awaited<ReturnType<Api['firefoxStatus']>>;
type Diagnostics = Awaited<ReturnType<Api['diagnostics']>>;
type LogResult = Awaited<ReturnType<Api['logs']>>;
type Tab =
  | 'Overview'
  | 'Subscriptions'
  | 'Xray Servers'
  | 'Firefox VPN'
  | 'Settings'
  | 'Logs & Diagnostics';
export interface ViewState {
  serverFilters?: ServerFilters;
  status: RouterStatus;
  data: RouterData;
  firefox: FirefoxStatus;
  locations: FirefoxLocations;
  tab: Tab;
  editSubscription: Subscription | null;
  root: HTMLDivElement;
  statusBadge?: HTMLElement;
  lastRefresh?: string;
  statusWarning?: string;
  firefoxStatusLine?: HTMLElement;
  signInId?: string | null;
  signInStatus?: SignInStatus;
  subscriptionDraft?: {name: string; url: string; feed: string};
  xrayOptionsDraft?: XrayOptions<string> | null;
  xrayRoutingRuleDraft?: (ExistingRoutingRule & {index: number}) | null;
  diagnosticResult?: Diagnostics;
  logResult?: LogResult;
}
export interface ViewMethods {
  load(): Promise<LoadValues>;
  render(values: LoadValues): HTMLDivElement;
  refreshStatus(): Promise<void>;
  refreshAll(): Promise<void>;
  perform(promise: Promise<unknown>, message?: string): Promise<void>;
  draw(): void;
  renderTab(): HTMLElement;
  renderOverview(): HTMLElement;
  statCard(label: string, value: unknown): HTMLElement;
  formatBytes(value: unknown): string;
  switchProvider(provider: Provider): void;
  renderSubscriptions(): HTMLElement;
  updateSubscription(sub: Subscription): void;
  renderServers(): HTMLElement;
  connectServer(server: Pick<ServerSummary, 'id' | 'name'>): void;
  renderManualServerCard(): HTMLElement;
  renderFirefox(): HTMLElement;
  renderSettings(): HTMLElement;
  renderXrayOptions(): HTMLElement;
  renderXrayRoutingRuleEditor(): HTMLElement;
  renderDiagnostics(): HTMLElement;
}
export interface Dependencies {
  translate: (label: string, ...values: (string | number)[]) => string;
  actions: typeof createActions;
  visibleServers: typeof visibleServers;
  view: {extend(methods: ViewMethods): unknown};
  ui: {
    addNotification(
      title: string | null,
      message: HTMLElement,
      type: string
    ): void;
  };
  poll: {add(callback: () => Promise<void>, interval: number): void};
  profile: {
    parseSubscription(value: unknown): {
      servers: ServerProfile[];
      duplicates: number;
      errors: string[];
    };
    normalizeManual(value: ManualProfile): ServerProfile;
  };
  element: CreateElement;
  components: typeof createComponents;
  resource: (name: string) => string;
  api: Api;
}

/** Builds the Vasle LuCI view with its loader-supplied dependencies. */
export function createView({
  translate,
  actions,
  visibleServers,
  view,
  ui,
  poll,
  profile,
  element,
  components,
  resource,
  api,
}: Dependencies) {
  function firefoxLabel(fx: FirefoxStatus) {
    if (!fx.available)
      return translate('Optional Arman VPN core not installed');
    return fx.running ? translate('Core running') : translate('Core stopped');
  }

  function providerLabel(status: RouterStatus) {
    const job = status.refresh;
    const provider = status.provider || translate('Status unavailable');
    if (job)
      return `${provider} · ${translate('Updating subscriptions')} ${job.completed}/${job.total}`;
    const last = status.last_refresh;
    if (!last) return provider;
    const label = last.cancelled
      ? translate('Update cancelled')
      : translate('Last update');
    return `${provider} · ${label} · ${last.completed - last.failed}/${last.total} ${translate('updated')} · ${last.failed} ${translate('failed')}`;
  }

  const {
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
  } = components(element, translate);
  function notify(message: string, type?: string) {
    ui.addNotification(null, text('p', message), type || 'info');
  }

  const {
    handlers,
    waitForRefresh,
    refreshOne,
    newSubscriptionId,
    validSubscriptionId,
    assertRpcSuccess,
  } = actions(api, ui, components(element, translate), notify, translate);

  const methods: ViewMethods & ThisType<ViewState & ViewMethods> = {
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
      else this.statusWarning = translate('Status unavailable');
      this.status = values[0] || {};
      this.data = values[1] || {subscriptions: [], servers: []};
      this.firefox = values[2] || {};
      this.locations = values[3] || {locations: []};
      this.tab = 'Overview';
      this.editSubscription = null;
      this.root = node('div', {class: 'vasle'});
      this.draw();
      const self = this;
      if (this.status.refresh) {
        void api
          .refreshProgress('')
          .then(async (job) => {
            assertRpcSuccess(job);
            if (job.token) await waitForRefresh(job);
            await self.refreshAll();
          })
          .catch(() =>
            notify(translate('Could not resume subscription progress'), 'error')
          );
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
          if (!status?.provider) throw new Error(translate('Missing provider'));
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
              const changed =
                self.firefox?.available !== fx[0]?.available ||
                self.firefox?.signed_in !== fx[0]?.signed_in ||
                self.signInStatus?.step !== fx[2]?.step;
              self.firefox = fx[0] || {};
              self.locations = fx[1] || {locations: []};
              if (fx[2]) {
                self.signInStatus = fx[2];
              }
              if (changed) self.draw();
              else if (self.firefoxStatusLine)
                self.firefoxStatusLine.textContent = firefoxLabel(self.firefox);
            });
          }
          if (self.tab === 'Overview') {
            const panel = self.root?.querySelector?.('.vpn-content');
            if (!panel) self.draw();
            else if (!panel.contains(document.activeElement))
              panel.replaceWith(self.renderOverview());
          }
          return;
        })
        .catch(() => {
          self.statusWarning = self.lastRefresh
            ? translate('Status unavailable. Last update ') + self.lastRefresh
            : translate('Status unavailable');
          if (self.statusBadge)
            self.statusBadge.textContent = self.statusWarning;
        });
    },

    draw() {
      const self = this;
      const nav: Tab[] = [
        'Overview',
        'Subscriptions',
        'Xray Servers',
        'Firefox VPN',
        'Settings',
        'Logs & Diagnostics',
      ];
      this.statusBadge = text(
        'span',
        this.statusWarning || providerLabel(this.status),
        'vpn-provider-pill'
      );
      const heading = node('header', {class: 'vpn-header'}, [
        node('div', {}, [
          text('h2', 'Vasle'),
          text(
            'p',
            translate('Manage the router’s VPN providers and Xray servers'),
            'vpn-muted'
          ),
        ]),
        this.statusBadge,
      ]);
      const tabs = navigation(nav, self.tab, (name) => {
        self.tab = name;
        self.draw();
        self.root.querySelector<HTMLButtonElement>('.vpn-tab-active')?.focus();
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
      const online =
        s.provider !== 'direct' &&
        (s.provider === 'xray'
          ? !!(
              s.xray &&
              s.xray.running &&
              s.transparent_proxy &&
              s.transparent_proxy.running
            )
          : !!(s.firefox && s.firefox.running));
      const proxyState =
        s.transparent_proxy?.state ||
        (s.transparent_proxy?.running ? 'active' : 'inactive');
      const uptime = s.uptime_seconds
        ? Math.floor(s.uptime_seconds / 60) + ' min'
        : '—';
      const stats = s.traffic || {};
      const server = selected.name || translate('No server selected');
      const recent =
        s.health?.checked &&
        Math.abs(Date.now() / 1000 - s.health.checked) <= 150;
      const verified = recent && s.health?.verified;
      const degraded =
        online &&
        s.provider === 'xray' &&
        s.monitor &&
        recent &&
        s.health?.verified === false;
      const connection = node(
        'div',
        {class: 'vpn-hero ' + (online && !degraded ? 'is-online' : '')},
        [
          node('div', {}, [
            text(
              'div',
              degraded
                ? translate('Check tunnel health')
                : online
                  ? s.provider === 'firefox'
                    ? translate('Firefox VPN running')
                    : s.monitor && verified
                      ? translate('Tunnel verified')
                      : translate('Routing active')
                  : s.guard === 'armed'
                    ? translate('LAN protection armed')
                    : s.provider === 'direct'
                      ? translate('Direct Internet')
                      : translate('Not connected'),
              'vpn-hero-status'
            ),
            text(
              'div',
              s.provider === 'firefox'
                ? s.firefox?.country || 'Firefox VPN'
                : server,
              'vpn-hero-server'
            ),
          ]),
          text('span', uptime, 'vpn-uptime'),
        ]
      );
      const actions = node('div', {class: 'vpn-actions'}, [
        button(
          'Connect Xray',
          () => {
            self.switchProvider('xray');
          },
          'cbi-button-action'
        ),
        button(
          'Disconnect',
          () => {
            self.switchProvider('direct');
          },
          'cbi-button-negative'
        ),
        button('Restart Xray', () => {
          void self.perform(
            api.serviceAction('restart'),
            translate('Xray restarted')
          );
        }),
      ]);
      const statusGrid = node('div', {class: 'vpn-stat-grid'}, [
        this.statCard('Provider', s.provider || 'direct'),
        this.statCard('Selected server', server),
        this.statCard(
          'Public IP',
          s.public_ip || translate('Opt in from Settings')
        ),
        this.statCard(
          'Server latency',
          selected.latency != null
            ? selected.latency + ' ms'
            : translate('Not tested')
        ),
        this.statCard(
          'Xray service',
          s.xray?.running ? translate('Running') : translate('Stopped')
        ),
        this.statCard(
          'Transparent proxy',
          s.transparent_proxy?.running
            ? translate('Running')
            : translate('Stopped')
        ),
        this.statCard(
          'LAN protection',
          s.guard === 'armed'
            ? translate('Armed')
            : s.guard === 'inactive'
              ? translate('Off')
              : translate('Unknown')
        ),
        this.statCard(
          'Tunnel health',
          !s.monitor
            ? translate('Disabled')
            : s.provider !== 'xray'
              ? translate('Idle')
              : s.health?.checked
                ? !recent
                  ? translate('Check overdue')
                  : s.health.status || translate('Unknown')
                : translate('Waiting for first check')
        ),
        this.statCard('WAN download', this.formatBytes(stats.download)),
        this.statCard('WAN upload', this.formatBytes(stats.upload)),
        ...(s.tunnel_stats
          ? [
              this.statCard(
                'Tunnel download since Xray start',
                s.tunnel_traffic
                  ? this.formatBytes(s.tunnel_traffic.download)
                  : translate('Unavailable')
              ),
              this.statCard(
                'Tunnel upload since Xray start',
                s.tunnel_traffic
                  ? this.formatBytes(s.tunnel_traffic.upload)
                  : translate('Unavailable')
              ),
            ]
          : []),
      ]);
      const quick = card('Quick controls', [
        connection,
        actions,
        s.guard === 'armed' && proxyState !== 'active'
          ? text(
              'p',
              translate(
                'LAN protection is still armed while routing is unavailable. Disconnect to release the rules and allow direct traffic.'
              ),
              'alert-message'
            )
          : '',
        proxyState === 'unhealthy'
          ? text(
              'p',
              translate(
                'Vasle cannot verify its firewall and routing state. Disconnect or restart was refused when cleanup could not be confirmed; check Logs & Diagnostics before changing providers.'
              ),
              'alert-message'
            )
          : proxyState === 'transitioning'
            ? text(
                'p',
                translate('A Vasle networking operation is still in progress.'),
                'alert-message'
              )
            : '',
        field(
          'Connect automatically on router startup',
          select(
            [
              ['0', translate('Disabled')],
              ['1', translate('Enabled')],
            ],
            s.autoconnect ? '1' : '0',
            {
              change: (ev) => {
                void self.perform(
                  api.setAutostart(ev.target.value === '1'),
                  translate('Startup connection setting saved')
                );
              },
            }
          )
        ),
      ]);
      return node('main', {class: 'vpn-content'}, [
        quick,
        card('Router status', [statusGrid]),
      ]);
    },

    statCard(label, value) {
      return node('div', {class: 'vpn-stat'}, [
        text('span', translate(label), 'vpn-muted'),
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
      const draft =
        this.subscriptionDraft ||
        (this.subscriptionDraft = {name: '', url: '', feed: ''});
      const name = input(
        'Subscription name',
        draft.name || (this.editSubscription ? this.editSubscription.name : ''),
        'text',
        {
          input(ev) {
            draft.name = ev.target.value;
          },
        }
      );
      const url = input(
        'HTTPS subscription URL (optional for pasted feeds)',
        draft.url ||
          (this.editSubscription ? this.editSubscription.url || '' : ''),
        'text',
        {
          input(ev) {
            draft.url = ev.target.value;
          },
        }
      );
      const feed = node('textarea', {
        class: 'vpn-input vpn-textarea',
        placeholder: translate(
          'Paste a Base64 subscription or vless:// / vmess:// links'
        ),
        input(ev) {
          draft.feed = ev.target.value;
        },
      });
      feed.value = draft.feed || '';
      const id = this.editSubscription ? this.editSubscription.id : '';
      const save = button(
        this.editSubscription
          ? 'Save changes and import feed'
          : 'Add subscription and import feed',
        () => {
          const n = name.value.trim();
          const u = url.value.trim();
          const raw = feed.value.trim();
          const requestedId = id || newSubscriptionId();
          if (!n) {
            return notify(translate('Enter a subscription name'), 'error');
          }
          if (!id && !u && !raw) {
            return notify(
              translate('Enter a subscription URL or paste a feed'),
              'error'
            );
          }
          if (!validSubscriptionId(requestedId)) {
            return notify(translate('Invalid subscription ID'), 'error');
          }
          const promise = api
            .saveSubscription(requestedId, n, u, true)
            .then((result) => {
              assertRpcSuccess(result);
              if (
                !result ||
                typeof result !== 'object' ||
                result.result !== true
              ) {
                throw new Error(
                  translate('The router could not save this subscription')
                );
              }
              if (result && result.id && !validSubscriptionId(result.id)) {
                throw new Error(
                  translate('The router returned an invalid subscription ID')
                );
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
              if (!result) return self.refreshAll();
              self.editSubscription = null;
              self.subscriptionDraft = {name: '', url: '', feed: ''};
              notify(
                translate(
                  'Imported {0} servers; skipped {1} duplicates and {2} invalid entries',
                  result.count,
                  result.duplicates,
                  result.errors
                ),
                'info'
              );
              return self.refreshAll();
            })
            .catch((error) => {
              notify(
                error.message || translate('Subscription import failed'),
                'error'
              );
            });
          return promise;
        },
        'cbi-button-action'
      );
      const list = subs.map((sub) => {
        return node('div', {class: 'vpn-list-row'}, [
          node('div', {}, [
            text('strong', sub.name),
            text(
              'small',
              (sub.server_count || 0) +
                translate(' servers · ') +
                (sub.has_url
                  ? translate('URL saved')
                  : translate('local feed')),
              'vpn-muted'
            ),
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
          button(
            'Delete',
            () => {
              if (
                confirm(translate('Delete this subscription and its servers?'))
              ) {
                void self.perform(
                  api.deleteSubscription(sub.id),
                  translate('Subscription deleted')
                );
              }
            },
            'cbi-button-negative'
          ),
        ]);
      });
      return node('main', {class: 'vpn-content'}, [
        card('Add or edit a subscription', [
          this.editSubscription
            ? text(
                'p',
                translate('Editing: ') + this.editSubscription.name,
                'vpn-muted'
              )
            : '',
          field('Name', name),
          field('Subscription URL', url),
          field('Feed contents', feed),
          save,
          this.editSubscription
            ? button('Cancel editing', () => {
                self.editSubscription = null;
                self.subscriptionDraft = {name: '', url: '', feed: ''};
                self.draw();
              })
            : '',
        ]),
        card(
          'Saved subscriptions',
          list.length
            ? list
            : [
                text(
                  'p',
                  translate(
                    'No subscriptions yet. Add a URL or paste a feed above.'
                  ),
                  'vpn-muted'
                ),
              ],
          button('Update all online subscriptions', () => {
            api
              .refreshAll()
              .then(waitForRefresh)
              .then((result) => {
                assertRpcSuccess(result);
                if (result.cancelled) return self.refreshAll();
                const failures = (result.results || []).filter((item) => {
                  return item.error;
                }).length;
                notify(
                  translate(
                    'Updated {0} subscriptions; {1} failed',
                    (result.results || []).length - failures,
                    failures
                  ),
                  failures ? 'error' : 'info'
                );
                return self.refreshAll();
              })
              .catch((e) => {
                notify(
                  e.message || translate('Subscription update failed'),
                  'error'
                );
              });
          })
        ),
      ]);
    },

    renderServers() {
      const self = this;
      const servers = (this.data.servers || []).slice();
      const filters = (this.serverFilters ??= {
        search: '',
        sort: 'name',
        subscription: '',
        favorites: '',
      });
      const subscriptions = this.data.subscriptions || [];
      if (!subscriptions.some((s) => s.id === filters.subscription))
        filters.subscription = '';
      const search = input(
        'Name, protocol, address or transport',
        filters.search,
        'search'
      );
      const subscription = select(
        [
          ['', translate('All subscriptions')],
          ...subscriptions.map((s) => [s.id, s.name]),
        ],
        filters.subscription,
        {'aria-label': translate('Subscription')}
      );
      const favorites = select(
        [
          ['', translate('All servers')],
          ['only', translate('Favorites only')],
        ],
        filters.favorites,
        {'aria-label': translate('Favorites')}
      );
      const sort = select(
        [
          ['name', translate('Name')],
          ['latency', translate('Latency')],
          ['protocol', translate('Protocol')],
        ],
        filters.sort,
        {'aria-label': translate('Sort servers')}
      );
      const visible = () => visibleServers(servers, filters);
      function filterRows() {
        const rows = visible();
        if (!rows.length)
          return [
            node('tr', {}, [
              node('td', {colspan: 7}, [translate('No matching servers')]),
            ]),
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
            text('td', server.availability || translate('Unknown')),
            node('td', {class: 'vpn-row-actions'}, [
              button(
                selected ? 'Selected' : 'Connect',
                () => {
                  self.connectServer(server);
                },
                selected ? '' : 'cbi-button-action'
              ),
              button(
                server.favorite ? '★' : '☆',
                () => {
                  void self.perform(
                    api.setFavorite(server.id, !server.favorite),
                    translate('Favorite updated')
                  );
                },
                '',
                {
                  'aria-label': translate('Favorite ') + server.name,
                  'aria-pressed': String(!!server.favorite),
                }
              ),
              button('Test', () => {
                void self.perform(
                  api.testLatency(server.id),
                  translate('Latency test finished')
                );
              }),
            ]),
          ]);
        });
      }
      const table = node('div', {class: 'vpn-table-wrap'}, [
        node('table', {class: 'table vpn-table'}, [
          node('thead', {}, [
            node(
              'tr',
              {},
              [
                'Server',
                'Protocol',
                'Subscription',
                translate('Transport / security'),
                translate('Latency'),
                'Availability',
                'Actions',
              ].map((h) => {
                return text('th', translate(h));
              })
            ),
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
          return notify(translate('No servers to test'), 'info');
        }
        function next() {
          if (!queue.length) {
            if (!active) {
              self
                .refreshAll()
                .then(() => {
                  notify(
                    translate('Tested ') + finished + translate(' servers'),
                    'info'
                  );
                })
                .catch(() =>
                  notify(translate('Could not refresh server results'), 'error')
                );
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
            .catch(() => {})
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
        const results: Array<
          Pick<ServerSummary, 'id' | 'name'> & {latency: number}
        > = [];
        let done = 0;
        if (!queue.length) {
          return notify(translate('No servers to test'), 'info');
        }
        function next() {
          if (!queue.length) {
            if (!active && done === total) {
              results.sort((a, b) => {
                return a.latency - b.latency;
              });
              if (!results.length) {
                return notify(
                  translate('No server responded to ping'),
                  'error'
                );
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
            .catch(() => {})
            .finally(() => {
              active--;
              next();
            });
        }
        for (let i = 0; i < Math.min(3, queue.length); i++) {
          next();
        }
      });
      return node('main', {class: 'vpn-content'}, [
        card('Xray servers', [
          node('div', {class: 'vpn-filters'}, [
            field('Search', search),
            field('Subscription', subscription),
            field('Favorites', favorites),
            field('Sort by', sort),
          ]),
          node('div', {class: 'vpn-actions'}, [testAll, fastest]),
          table,
        ]),
        this.renderManualServerCard(),
      ]);
    },

    renderManualServerCard() {
      const self = this;
      const protocol = select(
        [
          ['vless', 'VLESS'],
          ['vmess', 'VMess'],
        ],
        'vless'
      );
      const name = input('Name');
      const address = input('Server address');
      const port = input('Port', '443', 'number');
      const userId = input('UUID / ID');
      const network = select(
        [
          ['tcp', 'TCP'],
          ['ws', 'WebSocket'],
          ['grpc', 'gRPC'],
          ['httpupgrade', 'HTTPUpgrade'],
          ['http', 'HTTP/2'],
        ],
        'tcp'
      );
      const security = select(
        [
          ['tls', 'TLS'],
          ['reality', 'REALITY'],
          ['none', 'None'],
        ],
        'tls'
      );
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
        button(
          'Add manual server',
          () => {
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
              void self.perform(
                api.addManualServer(server),
                translate('Manual server saved')
              );
            } catch (error) {
              notify(
                error instanceof Error ? error.message : String(error),
                'error'
              );
            }
          },
          'cbi-button-action'
        ),
        text(
          'p',
          translate(
            'Manual profiles stay on the router. Import subscription links from the Subscriptions page.'
          ),
          'vpn-muted'
        ),
      ]);
    },

    renderFirefox() {
      const self = this;
      const fx = this.firefox || {};
      const locations = Array.isArray(this.locations.locations)
        ? this.locations.locations
        : [];
      const locationOptions = [
        ['fastest', translate('Fastest location')],
      ].concat(
        locations
          .map((x) => {
            return [
              x.country_code || x.code || '',
              (x.country_name || x.name || x.country_code || x.code || '') +
                (x.city_name ? ' · ' + x.city_name : ''),
            ];
          })
          .filter((x) => {
            return x[0];
          })
      );
      const location = select(locationOptions, 'fastest');
      const email = input('Firefox Account email', '', 'email');
      const password = input('Firefox Account password', '', 'password', {
        autocomplete: 'new-password',
      });
      this.firefoxStatusLine = text('p', firefoxLabel(fx), 'vpn-status-line');
      const body = [
        this.firefoxStatusLine,
        text(
          'p',
          fx.message ||
            fx.error ||
            translate(
              'The Arman core provides the Firefox VPN proxy and account session.'
            ),
          'vpn-muted'
        ),
      ];
      if (!fx.available) {
        body.push(
          text(
            'p',
            translate(
              'Install and configure the optional Arman VPN core separately before using Firefox VPN.'
            ),
            'vpn-muted'
          )
        );
      }
      (fx.accounts || []).forEach((account) => {
        body.push(
          text(
            'p',
            account.email + (account.status ? ' · ' + account.status : ''),
            'vpn-muted'
          )
        );
      });
      if (fx.available) {
        body.push(
          node('div', {class: 'vpn-actions'}, [
            button(
              'Connect Firefox VPN',
              () => {
                self.switchProvider('firefox');
              },
              'cbi-button-action'
            ),
            button('Disconnect Firefox VPN', () => {
              void self.perform(
                api.firefoxPower(false),
                translate('Firefox VPN disconnected')
              );
            }),
          ])
        );
      }
      body.push(field('Country / location', location));
      body.push(
        button('Select location', () => {
          void self.perform(
            api.firefoxSelectLocation(location.value),
            translate('Firefox VPN location updated')
          );
        })
      );
      body.push(
        text(
          'p',
          translate(
            'Firefox VPN integration is optional. The core runs a local SOCKS5 proxy on port 10810; this panel does not install it or expose it to WAN.'
          ),
          'vpn-muted'
        )
      );
      if (fx.available && !fx.signed_in) {
        body.push(
          node('div', {class: 'vpn-form-grid'}, [
            field('Firefox Account email', email),
            field('Password', password),
            button(
              'Sign in',
              () => {
                api
                  .firefoxSignIn(email.value, password.value)
                  .then((result) => {
                    assertRpcSuccess(result);
                    self.signInId = result.id || result.signin_id || '';
                    self.signInStatus = result;
                    password.value = '';
                    if (!self.signInId) {
                      notify(
                        result.message ||
                          translate('Sign-in request submitted'),
                        'info'
                      );
                    }
                    return self.refreshAll();
                  })
                  .catch((e) => {
                    password.value = '';
                    notify(e.message || translate('Sign-in failed'), 'error');
                  });
              },
              'cbi-button-action'
            ),
          ])
        );
      }
      const signInId = this.signInId;
      if (this.signInStatus && signInId) {
        const answer = input(
          this.signInStatus.message || translate('Verification code'),
          '',
          'text'
        );
        body.push(
          card('Sign-in verification', [
            text(
              'p',
              this.signInStatus.message ||
                this.signInStatus.step ||
                translate('Complete the requested verification.')
            ),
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
                  void self.perform(
                    api.firefoxSignInAnswer(signInId, answer.value),
                    translate('Verification response submitted')
                  );
                })
              : '',
          ])
        );
        if (
          this.signInStatus.step === 'done' ||
          this.signInStatus.step === 'failed' ||
          this.signInStatus.step === 'cancelled'
        ) {
          this.signInId = null;
        }
      }
      return node('main', {class: 'vpn-content'}, [card('Firefox VPN', body)]);
    },

    renderSettings() {
      const self = this;
      const s = this.status || {};
      function changePackage(action: 'update' | 'rollback') {
        const prompt =
          action === 'update'
            ? 'Install the staged Vasle update?'
            : 'Install the staged older Vasle package?';
        if (!confirm(translate(prompt))) return;
        return api
          .packageChange(action)
          .then((result) => {
            assertRpcSuccess(result);
            notify(
              translate(
                'Request accepted. Reopen Settings to check the result.'
              )
            );
          })
          .catch((error) =>
            notify(error.message || translate('Operation failed'), 'error')
          );
      }
      const provider = select(
        [
          ['direct', translate('Direct Internet')],
          ['xray', 'Xray'],
          ['firefox', 'Firefox VPN'],
        ],
        s.provider || 'direct'
      );
      const auto = select(
        [
          ['0', translate('Disabled')],
          ['1', translate('Enabled')],
        ],
        s.autoconnect ? '1' : '0'
      );
      const toggle = (enabled?: boolean) =>
        select(
          [
            ['0', translate('Disabled')],
            ['1', translate('Enabled')],
          ],
          enabled ? '1' : '0'
        );
      const strictDns = toggle(s.strict_dns);
      const killSwitch = toggle(s.kill_switch);
      const monitor = toggle(s.monitor);
      const tunnelStats = toggle(s.tunnel_stats);
      const fallback = select(
        [
          ['', translate('Restart only')],
          ...(this.data.servers || []).map((server) => [
            server.id,
            server.name,
          ]),
        ],
        s.fallback || ''
      );
      const routerProxy = select(
        [
          ['0', translate('Disabled')],
          ['1', translate('Enabled')],
        ],
        s.proxy_router ? '1' : '0'
      );
      const publicIp = select(
        [
          ['0', translate('Disabled')],
          ['1', translate('Enabled')],
        ],
        s.public_ip_enabled ? '1' : '0'
      );
      const autoUpdate = select(
        [
          ['0', translate('Disabled')],
          ['1', translate('Enabled')],
        ],
        s.auto_update ? '1' : '0'
      );
      const updateHours = select(
        [
          ['1', translate('Every hour')],
          ['3', translate('Every 3 hours')],
          ['6', translate('Every 6 hours')],
          ['12', translate('Every 12 hours')],
          ['24', translate('Daily')],
        ],
        String(s.refresh_hours || 6)
      );
      return node('main', {class: 'vpn-content'}, [
        card('Vasle package', [
          text(
            'p',
            translate(
              'Disconnect first. An administrator must stage a signed release. LuCI may reload.'
            ),
            'vpn-muted'
          ),
          text(
            'p',
            s.package_state === 'running'
              ? translate('Package change running')
              : s.package_state === 'complete'
                ? translate('Package change completed')
                : s.package_state === 'failed'
                  ? translate(
                      'Package change failed. Check the installed version.'
                    )
                  : ''
          ),
          button('Install staged update', () => changePackage('update')),
          button('Roll back Vasle', () => changePackage('rollback')),
        ]),
        card('Provider and startup', [
          field('Active provider', provider),
          button(
            'Apply provider',
            () => {
              const value = provider.value;
              if (
                value === 'direct' ||
                value === 'xray' ||
                value === 'firefox'
              ) {
                self.switchProvider(value);
              }
            },
            'cbi-button-action'
          ),
          field('Connect provider on router startup', auto),
          button('Save startup setting', () => {
            void self.perform(
              api.setAutostart(auto.value === '1'),
              translate('Startup setting saved')
            );
          }),
          text(
            'p',
            translate(
              'Only one provider is active at a time. Selecting a provider changes the router’s LAN routing.'
            ),
            'vpn-muted'
          ),
        ]),
        card('LAN protection and recovery', [
          text(
            'p',
            translate(
              'Disconnect before changing these settings. Protection starts when Vasle activates routing and ends on explicit disconnect.'
            ),
            'vpn-muted'
          ),
          field('LAN kill switch', killSwitch),
          text(
            'p',
            translate(
              'Blocks direct forwarding to public addresses from the configured LAN, including during Xray failures. Router traffic, private destinations and traffic before activation are outside its scope.'
            ),
            'vpn-muted'
          ),
          field('Strict LAN DNS', strictDns),
          text(
            'p',
            translate(
              'Configure public DNS addresses on clients first. TCP and UDP port 53 go through Xray. Queries to the router and private resolvers are blocked. Local names may stop resolving.'
            ),
            'vpn-muted'
          ),
          field('Monitor Xray and recover', monitor),
          text(
            'p',
            translate(
              'Checks up to two HTTPS destinations through the proxy every minute. After three failed rounds Vasle tries the fallback or restarts Xray. Recovery attempts are five minutes apart.'
            ),
            'vpn-muted'
          ),
          field('Fallback server', fallback),
          button('Save protection settings', () => {
            if (
              strictDns.value === '1' &&
              !s.strict_dns &&
              !confirm(
                translate(
                  'Clients using the router for DNS will lose name resolution. Have you configured public DNS on your clients?'
                )
              )
            )
              return;
            void self.perform(
              api.setProtection(
                strictDns.value === '1',
                killSwitch.value === '1',
                monitor.value === '1',
                fallback.value
              ),
              translate('Protection settings saved')
            );
          }),
        ]),
        card('Tunnel traffic', [
          field('Count Xray proxy traffic', tunnelStats),
          text(
            'p',
            translate(
              'Change while disconnected. On the next connection, local processes can read Xray statistics on 127.0.0.1:19095. Counters reset when Xray restarts.'
            ),
            'vpn-muted'
          ),
          button('Save tunnel counters', () =>
            self.perform(
              api.setTunnelStats(tunnelStats.value === '1'),
              translate('Tunnel counter setting saved')
            )
          ),
        ]),
        card('Router traffic', [
          field('Route router traffic through Xray', routerProxy),
          button('Save & apply router traffic', () => {
            void self.perform(
              api.setRouterProxy(routerProxy.value === '1'),
              translate('Router traffic setting saved.')
            );
          }),
          text(
            'p',
            translate(
              'Applies immediately when connected or at the next connection. Proxies outbound TCP and UDP from the router. Local traffic, DNS on port 53, and replies to incoming connections stay direct.'
            ),
            'vpn-muted'
          ),
        ]),
        card('Public IP lookup', [
          field('Display public IP', publicIp),
          button('Save public IP setting', () => {
            if (
              publicIp.value === '1' &&
              !confirm(
                translate(
                  'This sends a request to checkip.amazonaws.com to read the router’s public IP. Continue?'
                )
              )
            ) {
              return;
            }
            void self.perform(
              api.setPublicIp(publicIp.value === '1'),
              translate('Public IP setting saved')
            );
          }),
          text(
            'p',
            translate('The lookup stays disabled until you enable it here.'),
            'vpn-muted'
          ),
        ]),
        card('Subscription update schedule', [
          field('Refresh subscriptions automatically', autoUpdate),
          field('Subscription refresh interval', updateHours),
          button('Save subscription schedule', () => {
            void self.perform(
              api.setAutoUpdate(
                autoUpdate.value === '1',
                Number(updateHours.value)
              ),
              translate('Subscription schedule saved')
            );
          }),
          text(
            'p',
            translate(
              'When enabled, the router periodically downloads saved HTTPS subscription URLs. Local pasted feeds are not refreshed.'
            ),
            'vpn-muted'
          ),
        ]),
        this.renderXrayOptions(),
      ]);
    },

    renderXrayOptions() {
      const self = this;
      const stored = this.data.xray_options || {
        dns: {mode: 'current', servers: [], queryStrategy: 'current'},
        routing: {domainStrategy: 'current', rules: []},
      };
      const draft: XrayOptions<string> =
        this.xrayOptionsDraft ||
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
              ? stored.routing.rules.map((rule) => ({...rule}))
              : [],
          },
        });
      let dnsServers: HTMLTextAreaElement;
      const dnsMode = select(
        [
          ['current', translate('Keep current Xray DNS servers')],
          ['udp', translate('UDP DNS')],
          ['tcp', translate('TCP DNS')],
          ['tcp-local', translate('TCP DNS (direct/local)')],
          ['doh', translate('DNS over HTTPS (DoH)')],
          ['doh-local', translate('DoH (direct/local)')],
          ['doq-local', translate('DNS over QUIC (direct/local)')],
        ],
        draft.dns.mode,
        {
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
        }
      );
      const dnsServerAttrs: Attributes<HTMLTextAreaElement> = {
        class: 'vpn-input vpn-textarea',
        rows: 4,
        placeholder:
          draft.dns.mode.indexOf('doh') === 0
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
      const queryStrategy = select(
        [
          ['current', translate('Keep current strategy')],
          ['UseIP', translate('IPv4 and IPv6')],
          ['UseIPv4', translate('IPv4 only')],
          ['UseIPv6', translate('IPv6 only')],
          ['UseSystem', translate('Follow system gateways')],
        ],
        draft.dns.queryStrategy,
        {
          change: (ev) => {
            draft.dns.queryStrategy = ev.target.value;
          },
        }
      );
      const domainStrategy = select(
        [
          ['current', translate('Keep current strategy')],
          ['AsIs', translate('Match domain names only')],
          ['IPIfNonMatch', translate('Resolve if no domain rule matches')],
          ['IPOnDemand', translate('Resolve when an IP rule is reached')],
        ],
        draft.routing.domainStrategy,
        {
          change: (ev) => {
            draft.routing.domainStrategy = ev.target.value;
          },
        }
      );
      const tags = this.data.outbound_tags || [];
      const activeRouting = this.data.active_routing || {
        domainStrategy: 'AsIs',
        rules: [],
      };
      const activeRules = Array.isArray(activeRouting.rules)
        ? activeRouting.rules
        : [];
      const activeRuleRows = activeRules.map((rule, index) => {
        const action =
          rule.editable && rule.baselineIndex != null
            ? button(
                'Edit',
                () => {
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
                },
                'cbi-button'
              )
            : text(
                'span',
                rule.protected ? 'Protected' : 'Read-only',
                'vpn-muted'
              );
        const editor =
          self.xrayRoutingRuleDraft &&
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
          choices = [['', translate('No Xray outbounds found')]];
        }
        const action = select(choices, rule.outboundTag, {
          change: (ev) => {
            rule.outboundTag = ev.target.value;
          },
        });
        const network = select(
          [
            ['', translate('Any network')],
            ['tcp', 'TCP'],
            ['udp', 'UDP'],
            ['tcp,udp', translate('TCP and UDP')],
          ],
          rule.network || '',
          {
            change: (ev) => {
              rule.network = ev.target.value;
            },
          }
        );
        return node('section', {class: 'vpn-rule-row'}, [
          node('div', {class: 'vpn-rule-title'}, [
            text('strong', translate('Rule ') + (index + 1)),
          ]),
          field(
            'Domains (comma-separated)',
            input('geosite:cn, domain:example.com', rule.domain || '', 'text', {
              input: (ev) => {
                rule.domain = ev.target.value;
              },
            })
          ),
          field(
            'IPs / CIDRs (comma-separated)',
            input('geoip:ir, 192.0.2.0/24', rule.ip || '', 'text', {
              input: (ev) => {
                rule.ip = ev.target.value;
              },
            })
          ),
          field(
            'Ports / ranges',
            input('80,443,1000-2000', rule.port || '', 'text', {
              input: (ev) => {
                rule.port = ev.target.value;
              },
            })
          ),
          field('Network', network),
          field('Send matching traffic to', action),
          node('div', {class: 'vpn-actions vpn-rule-actions'}, [
            button(
              '↑',
              () => {
                if (index > 0) {
                  draft.routing.rules.splice(index, 1);
                  draft.routing.rules.splice(index - 1, 0, rule);
                  self.draw();
                }
              },
              '',
              {title: translate('Move rule up'), disabled: index === 0}
            ),
            button(
              '↓',
              () => {
                if (index < draft.routing.rules.length - 1) {
                  draft.routing.rules.splice(index, 1);
                  draft.routing.rules.splice(index + 1, 0, rule);
                  self.draw();
                }
              },
              '',
              {
                title: translate('Move rule down'),
                disabled: index === draft.routing.rules.length - 1,
              }
            ),
            button(
              'Remove',
              () => {
                draft.routing.rules.splice(index, 1);
                self.draw();
              },
              'cbi-button-negative'
            ),
          ]),
        ]);
      });
      const save = button(
        'Apply DNS and routing settings',
        () => {
          if (
            self.status.xray?.running &&
            !confirm(
              translate(
                'Applying these settings restarts Xray. VPN connections may briefly drop. Continue?'
              )
            )
          ) {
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
              notify(
                result.restarted
                  ? translate('DNS and routing saved; Xray restarted')
                  : translate('DNS and routing saved'),
                'info'
              );
              return self.refreshAll();
            })
            .catch((error) => {
              notify(
                error.message || translate('Could not save Xray settings'),
                'error'
              );
            });
        },
        'cbi-button-action'
      );
      const reset = button('Restore existing Xray DNS and routing', () => {
        if (
          self.status.xray?.running &&
          !confirm(
            translate(
              'Restoring the original Xray DNS and routing restarts Xray. Continue?'
            )
          )
        ) {
          return;
        }
        const options = {
          dns: {mode: 'current', servers: '', queryStrategy: 'current'},
          routing: {
            domainStrategy: 'current',
            rules: [],
            restoreBaseline: true,
          },
        };
        self.xrayOptionsDraft = null;
        void self.perform(
          api.saveXrayOptions(options),
          translate('Existing Xray DNS and routing restored')
        );
      });
      return card('Xray DNS and routing', [
        text(
          'p',
          translate(
            'Enter one DNS server per line. UDP/TCP and DoQ accept an IP or hostname with an optional port; DoH requires an HTTPS URL. The direct/local modes bypass Xray routing and use the router’s WAN path.'
          ),
          'vpn-muted'
        ),
        field('DNS transport', dnsMode),
        field('DNS servers', dnsServers),
        field('Address query strategy', queryStrategy),
        field('Domain matching strategy', domainStrategy),
        text(
          'p',
          translate(
            'Vasle rules are checked from top to bottom. Keep one or more match fields empty to match only the fields you enter. For domain-based IP matching, use IPIfNonMatch or IPOnDemand. DNS interception and private-network bypass rules remain protected.'
          ),
          'vpn-muted'
        ),
        node(
          'div',
          {class: 'vpn-rule-list'},
          ruleRows.length
            ? ruleRows
            : [text('p', translate('No additional Vasle rules.'), 'vpn-muted')]
        ),
        node('section', {class: 'vpn-active-routing'}, [
          text('h4', translate('Active Xray rules')),
          text(
            'p',
            translate(
              'Rules are checked in order. Edit changes the selected existing rule and restarts Xray after validation. DNS interception and private-network bypass rules are protected.'
            ),
            'vpn-muted'
          ),
          text(
            'p',
            translate('Domain strategy: ') +
              (activeRouting.domainStrategy || 'AsIs'),
            'vpn-muted'
          ),
          node(
            'div',
            {class: 'vpn-active-rule-list'},
            activeRules.length
              ? activeRuleRows
              : [
                  text(
                    'p',
                    translate('No active Xray routing rules.'),
                    'vpn-muted'
                  ),
                ]
          ),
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
        node('div', {class: 'vpn-actions'}, [save, reset]),
        text(
          'p',
          translate(
            'Supported DNS transports: UDP, TCP, DoH, and local DoQ. DNS-over-TLS is not exposed by this Xray DNS configuration. Use the installed Xray outbounds as routing targets.'
          ),
          'vpn-muted'
        ),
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
      const network = select(
        [
          ['', translate('Any network')],
          ['tcp', 'TCP'],
          ['udp', 'UDP'],
          ['tcp,udp', translate('TCP and UDP')],
        ],
        draft.network,
        {
          change: (ev) => {
            draft.network = ev.target.value;
          },
        }
      );
      return node('div', {class: 'vpn-active-rule-editor'}, [
        text(
          'p',
          translate(
            'Edit this existing rule. Other Xray fields are kept as they are.'
          ),
          'vpn-muted'
        ),
        field(
          'Domains (comma-separated)',
          input('domain:example.com, regexp:.*\\.ir$', draft.domain, 'text', {
            input: (ev) => {
              draft.domain = ev.target.value;
            },
          })
        ),
        field(
          'IPs / CIDRs (comma-separated)',
          input('geoip:ir, 192.0.2.0/24', draft.ip, 'text', {
            input: (ev) => {
              draft.ip = ev.target.value;
            },
          })
        ),
        field(
          'Ports / ranges',
          input('80,443,1000-2000', draft.port, 'text', {
            input: (ev) => {
              draft.port = ev.target.value;
            },
          })
        ),
        field('Network', network),
        field(
          'Protocols (comma-separated)',
          input('bittorrent', draft.protocol, 'text', {
            input: (ev) => {
              draft.protocol = ev.target.value;
            },
          })
        ),
        field(
          'Inbound tags (comma-separated)',
          input('transparent', draft.inboundTag, 'text', {
            input: (ev) => {
              draft.inboundTag = ev.target.value;
            },
          })
        ),
        field('Send matching traffic to', outbound),
        node('div', {class: 'vpn-actions'}, [
          button(
            'Save rule',
            () => {
              if (
                self.status.xray?.running &&
                !confirm(
                  translate(
                    'Saving this rule restarts Xray. VPN connections may briefly drop. Continue?'
                  )
                )
              ) {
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
                  notify(
                    result.restarted
                      ? translate('Xray rule saved; Xray restarted')
                      : translate('Xray rule saved'),
                    'info'
                  );
                  return self.refreshAll();
                })
                .catch((error) => {
                  notify(
                    error.message || translate('Could not save Xray rule'),
                    'error'
                  );
                });
            },
            'cbi-button-action'
          ),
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
      const logText =
        this.logResult && this.logResult.lines
          ? this.logResult.lines.join('\n')
          : '';
      return node('main', {class: 'vpn-content'}, [
        card('Service health and connectivity', [
          button(
            'Run DNS and service checks',
            () => {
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
            },
            'cbi-button-action'
          ),
          button('Test internet connection', () => {
            api
              .internetTest()
              .then((result) => {
                assertRpcSuccess(result);
                notify(
                  result.detail +
                    ' (' +
                    result.http_status +
                    ', ' +
                    result.seconds +
                    ' s)',
                  result.ok ? 'info' : 'error'
                );
              })
              .catch((e) => {
                notify(e.message, 'error');
              });
          }),
          diag.dns
            ? text(
                'p',
                translate('DNS: ') +
                  (diag.dns.ok ? 'OK' : 'Failed') +
                  ' · ' +
                  diag.dns.summary
              )
            : text(
                'p',
                translate(
                  'Run checks to inspect DNS, Xray, transparent proxy, and optional Firefox VPN.'
                )
              ),
          diag.dns
            ? node('div', {class: 'vpn-stat-grid'}, [
                this.statCard(
                  'Xray service',
                  diag.xray ? translate('Running') : translate('Stopped')
                ),
                this.statCard(
                  'Traffic interception',
                  diag.transparent_proxy
                    ? translate('Active')
                    : translate('Inactive')
                ),
                this.statCard(
                  'Firefox VPN core',
                  diag.firefox
                    ? translate('Running')
                    : translate('Stopped or unavailable')
                ),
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
              .catch(() =>
                notify(translate('Could not load service logs'), 'error')
              );
          }),
          button('Hide displayed logs', () => {
            self.logResult = undefined;
            self.draw();
          }),
          node('pre', {class: 'vpn-log'}, [
            logText || translate('No logs loaded.'),
          ]),
        ]),
        card('Support information', [
          text(
            'p',
            translate(
              'Xray, transparent proxy, and Arman VPN log entries are redacted before display. Authentication tokens, subscription URLs, and UUIDs are hidden.'
            )
          ),
        ]),
      ]);
    },
  };
  return view.extend(methods);
}
