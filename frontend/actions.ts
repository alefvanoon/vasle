import type {ServerSummary, XrayOptions, ExistingRoutingRule} from './rpc';
import type {Dependencies, ViewState, ViewMethods} from './view';
type Dashboard = ViewState & ViewMethods;
type Api = Dependencies['api'];
type Handlers = Pick<
  ViewMethods,
  | 'load'
  | 'refreshAll'
  | 'perform'
  | 'switchProvider'
  | 'updateSubscription'
  | 'connectServer'
>;

export function createActions(
  api: Api,
  ui: Dependencies['ui'],
  {text, button, node}: ReturnType<Dependencies['components']>,
  notify: (message: string, type?: string) => void,
  translate: (label: string, ...values: (string | number)[]) => string,
  profile: Dependencies['profile']
) {
  function assertRpcSuccess(result: unknown) {
    if (
      result &&
      typeof result === 'object' &&
      'result' in result &&
      result.result === false &&
      !('error' in result && result.error)
    )
      throw new Error(translate('Operation failed'));
    if (
      result &&
      typeof result === 'object' &&
      'error' in result &&
      result.error
    ) {
      throw new Error(String(result.error));
    }
  }

  async function waitForRefresh(job: Awaited<ReturnType<Api['refreshAll']>>) {
    assertRpcSuccess(job);
    const token = job.token;
    if (!token) throw new Error(translate('Subscription update did not start'));
    let progress = await api.refreshProgress(token);
    assertRpcSuccess(progress);
    if (progress.running) {
      const label = text('span', translate('Updating subscriptions… '));
      const cancel = button('Cancel', async () => {
        try {
          assertRpcSuccess(await api.cancelRefresh(token));
          label.textContent = translate('Update cancelled');
        } catch {
          notify(translate('Could not cancel update'), 'error');
        }
      });
      const notice = node('div', {}, [label, cancel]);
      ui.addNotification(null, notice, 'info');
      try {
        while (progress.running) {
          label.textContent = translate(
            'Updated {0} of {1} subscriptions ',
            progress.results.length,
            progress.total
          );
          await new Promise<void>((resolve) =>
            window.setTimeout(resolve, 1500)
          );
          progress = await api.refreshProgress(token);
          assertRpcSuccess(progress);
        }
      } finally {
        notice.remove();
      }
    }
    if (!Array.isArray(progress.results))
      throw new Error(translate('Update status unavailable'));
    return progress;
  }

  async function refreshOne(id: string) {
    const progress = await waitForRefresh(await api.refreshSubscription(id));
    if (progress.cancelled) return null;
    const result = progress.results[0];
    assertRpcSuccess(result);
    if (!result?.count) throw new Error(translate('No servers imported'));
    return {
      count: result.count,
      duplicates: result.duplicates || 0,
      errors: result.invalid || 0,
    };
  }

  function validSubscriptionId(id: unknown): id is string {
    return typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
  }

  function newSubscriptionId() {
    return (
      'sub-' +
      Date.now().toString(36) +
      '-' +
      Math.random().toString(36).slice(2, 10)
    );
  }

  function changePackage(
    action: 'update' | 'rollback' | 'check-update' | 'update-online'
  ) {
    const prompt =
      action === 'update-online'
        ? 'Install the newest compatible signed Vasle release from GitHub? LuCI may reload.'
        : action === 'update'
          ? 'Install the staged Vasle update?'
          : 'Install the staged older Vasle package?';
    if (action !== 'check-update' && !confirm(translate(prompt))) return;
    return api
      .packageChange(action)
      .then((result) => {
        assertRpcSuccess(result);
        notify(translate('Request accepted. Settings will show the result.'));
      })
      .catch((error) =>
        notify(error.message || translate('Operation failed'), 'error')
      );
  }

  async function saveFeed(
    self: ViewState & ViewMethods,
    id: string,
    name: string,
    url: string,
    raw: string
  ) {
    const requestedId = id || newSubscriptionId();
    if (!name) return notify(translate('Enter a subscription name'), 'error');
    if (!id && !url && !raw)
      return notify(
        translate('Enter a subscription URL or paste a feed'),
        'error'
      );
    if (!validSubscriptionId(requestedId))
      return notify(translate('Invalid subscription ID'), 'error');
    try {
      const parsed = raw ? profile.parseSubscription(raw) : null;
      if (parsed && !parsed.servers.length)
        throw new Error(translate('No servers imported'));
      const saved = await api.saveSubscription(requestedId, name, url, true);
      assertRpcSuccess(saved);
      if (saved.result !== true)
        throw new Error(
          translate('The router could not save this subscription')
        );
      const savedId = saved.id ?? requestedId;
      if (!validSubscriptionId(savedId) || savedId !== requestedId)
        throw new Error(
          translate('The router returned an invalid subscription ID')
        );
      let result;
      if (parsed) {
        const updated = await api.replaceServers(savedId, parsed.servers);
        assertRpcSuccess(updated);
        if (updated.result !== true)
          throw new Error(translate('Subscription import failed'));
        result = {
          count: parsed.servers.length,
          duplicates: parsed.duplicates,
          errors: parsed.errors.length,
        };
      } else {
        result = await refreshOne(savedId);
      }
      if (result) {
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
      }
      await self.refreshAll();
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : translate('Subscription import failed'),
        'error'
      );
    }
  }

  function failure(error: unknown, fallback = 'Operation failed') {
    notify(
      error instanceof Error && error.message
        ? error.message
        : translate(fallback),
      'error'
    );
  }

  async function diagnose(
    self: Dashboard,
    kind: 'checks' | 'internet' | 'logs'
  ) {
    try {
      if (kind === 'internet') {
        const result = await api.internetTest();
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
        return;
      }
      if (kind === 'logs') {
        const logs = await api.logs();
        assertRpcSuccess(logs);
        self.logResult = logs;
      } else {
        const checks = await api.diagnostics();
        assertRpcSuccess(checks);
        self.diagnosticResult = checks;
      }
      self.draw();
    } catch (error) {
      failure(
        error,
        kind === 'logs' ? 'Could not load service logs' : 'Operation failed'
      );
    }
  }

  async function updateFeeds(self: Dashboard) {
    try {
      const result = await waitForRefresh(await api.refreshAll());
      if (!result.cancelled) {
        const failures = result.results.filter(
          (item) => item.error || item.result === false
        ).length;
        notify(
          translate(
            'Updated {0} subscriptions; {1} failed',
            result.results.length - failures,
            failures
          ),
          failures ? 'error' : 'info'
        );
      }
      await self.refreshAll();
    } catch (error) {
      failure(error, 'Subscription update failed');
    }
  }

  async function signIn(self: Dashboard, email: string, password: string) {
    try {
      const result = await api.firefoxSignIn(email, password);
      assertRpcSuccess(result);
      self.signInId = result.id || result.signin_id || '';
      self.signInStatus = result;
      if (!self.signInId)
        notify(
          result.message || translate('Sign-in request submitted'),
          'info'
        );
      await self.refreshAll();
    } catch (error) {
      failure(error, 'Sign-in failed');
    }
  }

  async function saveRouting(
    self: Dashboard,
    change: XrayOptions<string> | {index: number; rule: ExistingRoutingRule}
  ) {
    const rule = 'rule' in change;
    try {
      const result = await (rule
        ? api.saveXrayRoutingRule(change.index, change.rule)
        : api.saveXrayOptions(change));
      assertRpcSuccess(result);
      if (rule) self.xrayRoutingRuleDraft = null;
      else self.xrayOptionsDraft = null;
      const message = rule
        ? result.restarted
          ? 'Xray rule saved; Xray restarted'
          : 'Xray rule saved'
        : result.restarted
          ? 'DNS and routing saved; Xray restarted'
          : 'DNS and routing saved';
      notify(translate(message), 'info');
      await self.refreshAll();
    } catch (error) {
      failure(
        error,
        rule ? 'Could not save Xray rule' : 'Could not save Xray settings'
      );
    }
  }

  async function testServers(
    self: Dashboard,
    servers: ServerSummary[],
    connect: boolean
  ) {
    if (!servers.length) return notify(translate('No servers to test'), 'info');
    let next = 0,
      failed = 0;
    const replies: {server: ServerSummary; latency: number}[] = [];
    async function worker() {
      while (next < servers.length) {
        const server = servers[next++];
        try {
          const result = await api.testLatency(server.id);
          assertRpcSuccess(result);
          if (
            typeof result.latency === 'number' &&
            Number.isFinite(result.latency) &&
            result.latency >= 0
          )
            replies.push({server, latency: result.latency});
          else if (result.latency !== null) failed++;
        } catch {
          failed++;
        }
      }
    }
    await Promise.all(
      Array.from({length: Math.min(3, servers.length)}, worker)
    );
    if (failed)
      notify(
        translate('{0} of {1} latency tests failed', failed, servers.length),
        'error'
      );
    if (connect) {
      replies.sort((a, b) => a.latency - b.latency);
      if (replies.length) self.connectServer(replies[0].server);
      else if (!failed)
        notify(translate('No server responded to ping'), 'error');
      return;
    }
    try {
      await self.refreshAll();
      if (!failed)
        notify(
          translate('Tested ') + servers.length + translate(' servers'),
          'info'
        );
    } catch (error) {
      failure(error, 'Could not refresh server results');
    }
  }

  const handlers: Handlers & ThisType<ViewState & ViewMethods> = {
    load() {
      return Promise.all([
        api.status().catch(() => {
          return {};
        }),
        api.data().catch(() => {
          return {subscriptions: [], servers: []};
        }),
        api.firefoxStatus().catch(() => {
          return {available: false};
        }),
        api.firefoxLocations().catch(() => {
          return {locations: []};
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
          notify(message || translate('Done'), 'info');
          return self.refreshAll();
        })
        .catch((error) => {
          notify(error.message || translate('Operation failed'), 'error');
        });
    },

    switchProvider(provider) {
      if (
        provider !== 'direct' &&
        !confirm(
          translate('Switch the router’s LAN traffic to ') +
            provider +
            translate('? Current connections may briefly reset.')
        )
      ) {
        return;
      }
      void this.perform(
        api.setProvider(provider),
        provider === 'direct'
          ? translate('Direct Internet selected')
          : provider + translate(' provider selected')
      );
    },

    updateSubscription(sub) {
      const self = this;
      void refreshOne(sub.id)
        .then((result) => {
          if (!result) return self.refreshAll();
          notify(
            translate(
              'Updated {0}: {1} servers, {2} duplicates skipped',
              sub.name,
              result.count,
              result.duplicates
            ),
            'info'
          );
          return self.refreshAll();
        })
        .catch((error) =>
          notify(
            error.message || translate('Subscription update failed'),
            'error'
          )
        );
    },

    connectServer(server) {
      const self = this;
      function connect() {
        return api
          .selectServer(server.id)
          .then((result) => {
            assertRpcSuccess(result);
            return (self.status.provider || 'direct') === 'xray'
              ? {result: true}
              : api.setProvider('xray');
          })
          .then((result) => {
            assertRpcSuccess(result);
            notify(translate('Connected to ') + server.name, 'info');
            return self.refreshAll();
          })
          .catch((error) => {
            notify(
              error.message || translate('Could not connect to server'),
              'error'
            );
          });
      }
      if (
        (this.status.provider || 'direct') !== 'xray' &&
        !confirm(
          translate('Connect the router’s LAN traffic to ') + server.name + '?'
        )
      ) {
        return;
      }
      void connect();
    },
  };
  return {
    handlers,
    waitForRefresh,
    testServers,
    signIn,
    saveRouting,
    updateFeeds,
    diagnose,
    saveFeed,
    changePackage,
    assertRpcSuccess,
  };
}
