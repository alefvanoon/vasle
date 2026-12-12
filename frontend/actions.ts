import type {Dependencies, ViewState, ViewMethods} from './view';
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
  notify: (message: string, type?: string) => void
) {
  function assertRpcSuccess(result: unknown) {
    if (
      result &&
      typeof result === 'object' &&
      'result' in result &&
      result.result === false &&
      !('error' in result && result.error)
    )
      throw new Error('Operation failed');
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
    if (!token) throw new Error('Subscription update did not start');
    let progress = await api.refreshProgress(token);
    assertRpcSuccess(progress);
    if (progress.running) {
      const label = text('span', 'Updating subscriptions… ');
      const cancel = button('Cancel', async () => {
        try {
          assertRpcSuccess(await api.cancelRefresh(token));
          label.textContent = 'Update cancelled';
        } catch {
          notify('Could not cancel update', 'error');
        }
      });
      const notice = node('div', {}, [label, cancel]);
      ui.addNotification(null, notice, 'info');
      try {
        while (progress.running) {
          label.textContent = `Updated ${progress.results.length} of ${progress.total} subscriptions `;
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
      throw new Error('Update status unavailable');
    return progress;
  }

  async function refreshOne(id: string) {
    const progress = await waitForRefresh(await api.refreshSubscription(id));
    if (progress.cancelled) return null;
    const result = progress.results[0];
    assertRpcSuccess(result);
    if (!result?.count) throw new Error('No servers imported');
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
          notify(message || 'Done', 'info');
          return self.refreshAll();
        })
        .catch((error) => {
          notify(error.message || 'Operation failed', 'error');
        });
    },

    switchProvider(provider) {
      if (
        provider !== 'direct' &&
        !confirm(
          'Switch the router’s LAN traffic to ' +
            provider +
            '? Current connections may briefly reset.'
        )
      ) {
        return;
      }
      void this.perform(
        api.setProvider(provider),
        provider === 'direct'
          ? 'Direct Internet selected'
          : provider + ' provider selected'
      );
    },

    updateSubscription(sub) {
      const self = this;
      void refreshOne(sub.id)
        .then((result) => {
          if (!result) return self.refreshAll();
          notify(
            'Updated ' +
              sub.name +
              ': ' +
              result.count +
              ' servers, ' +
              result.duplicates +
              ' duplicates skipped',
            'info'
          );
          return self.refreshAll();
        })
        .catch((error) =>
          notify(error.message || 'Subscription update failed', 'error')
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
            notify('Connected to ' + server.name, 'info');
            return self.refreshAll();
          })
          .catch((error) => {
            notify(error.message || 'Could not connect to server', 'error');
          });
      }
      if (
        (this.status.provider || 'direct') !== 'xray' &&
        !confirm('Connect the router’s LAN traffic to ' + server.name + '?')
      ) {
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
