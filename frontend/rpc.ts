import type {ServerProfile} from './profile';

/** Provider names accepted by the Vasle service. */
export type Provider = 'direct' | 'xray' | 'firefox';
/** Status returned by the Vasle router RPC, including optional service details. */
export interface RouterStatus {
  app_version?: string;
  app_updates?: 'manual' | 'check' | 'install';
  app_prereleases?: boolean;
  app_release?: {status?: string; version?: string; checked?: number};
  package_state?: 'running' | 'complete' | 'failed' | null;
  provider?: Provider;
  selected?: Partial<ServerSummary> | null;
  xray?: {running?: boolean};
  transparent_proxy?: {running?: boolean; state?: string};
  firefox?: {running?: boolean; country?: string};
  traffic?: {download?: number; upload?: number};
  tunnel_stats?: boolean;
  tunnel_traffic?: {download: number; upload: number} | null;
  uptime_seconds?: number;
  autoconnect?: boolean;
  proxy_router?: boolean;
  kill_switch?: boolean;
  strict_dns?: boolean;
  monitor?: boolean;
  refresh?: {completed: number; total: number};
  last_refresh?: {
    completed: number;
    total: number;
    cancelled: boolean;
    failed: number;
  };
  fallback?: string;
  guard?: string;
  health?: {
    status?: string;
    checked?: number;
    failures?: number;
    verified?: boolean;
  };
  public_ip?: string | null;
  public_ip_enabled?: boolean;
  auto_update?: boolean;
  refresh_hours?: number;
}
/** Subscription metadata exposed to the UI. */
export interface Subscription {
  id: string;
  name: string;
  url?: string;
  has_url?: boolean;
  server_count?: number;
}
/** Server metadata exposed to the UI without its credentials. */
export interface ServerSummary {
  id: string;
  name: string;
  protocol: string;
  address: string;
  port: number;
  network: string;
  security: string;
  subscription_id?: string;
  favorite?: boolean;
  latency?: number | null;
  availability?: string;
}
/** Editable matches for an additional Vasle routing rule. */
export interface RoutingRule {
  domain: string;
  ip: string;
  port: string;
  network: string;
  outboundTag: string;
}
/** Editable matches for an existing Xray routing rule. */
export interface ExistingRoutingRule extends RoutingRule {
  protocol: string;
  inboundTag: string;
}
/** Sanitized route metadata returned by the router. */
export interface ActiveRoutingRule {
  domain?: unknown;
  ip?: unknown;
  port?: unknown;
  network?: unknown;
  protocol?: unknown;
  inboundTag?: unknown;
  source?: unknown;
  user?: unknown;
  attrs?: unknown;
  outboundTag?: string;
  balancerTag?: string;
  protected?: boolean;
  editable?: boolean;
  baselineIndex?: number | null;
}
/** DNS and routing settings, with either stored or form DNS servers. */
export interface XrayOptions<Servers> {
  dns: {mode: string; servers: Servers; queryStrategy: string};
  routing: {
    domainStrategy: string;
    rules: RoutingRule[];
    restoreBaseline?: boolean;
  };
}
/** Settings and subscription data returned by the router. */
export interface RouterData {
  subscriptions: Subscription[];
  servers: ServerSummary[];
  selected_server?: string | null;
  outbound_tags?: string[];
  active_routing?: {domainStrategy?: string; rules: ActiveRoutingRule[]};
  xray_options?: XrayOptions<string[]>;
}
interface RpcResult {
  error?: string;
  result?: boolean;
}
interface FirefoxStatus extends RpcResult {
  available?: boolean;
  running?: boolean;
  signed_in?: boolean;
  message?: string;
  accounts?: Array<{email: string; status?: string}>;
}
interface FirefoxLocation {
  country_code?: string;
  code?: string;
  country_name?: string;
  name?: string;
  city_name?: string;
}
/** Available Firefox VPN locations. */
export interface FirefoxLocations {
  locations: FirefoxLocation[];
}
/** State returned during the optional Firefox VPN sign-in flow. */
export interface SignInStatus extends RpcResult {
  id?: string;
  signin_id?: string;
  step?: string;
  message?: string;
}
interface Diagnostics extends RpcResult {
  xray?: boolean;
  transparent_proxy?: boolean;
  firefox?: boolean;
  dns?: {ok: boolean; summary: string};
  internet_test?: string;
}
type RpcMethods = {
  status: [[], RouterStatus];
  getData: [[], RouterData];
  diagnostics: [[], Diagnostics];
  logs: [[], RpcResult & {lines?: string[]}];
  saveSubscription: [
    [id: string, name: string, url: string, enabled: boolean],
    RpcResult & {id?: string},
  ];
  deleteSubscription: [[id: string], RpcResult];
  refreshSubscription: [[id: string], RpcResult & {token?: string}];
  refreshAll: [[], RpcResult & {token?: string}];
  refreshProgress: [
    [token: string],
    RpcResult & {
      token?: string;
      cancelled?: boolean;
      running: boolean;
      total: number;
      results: (RpcResult & {
        count?: number;
        duplicates?: number;
        invalid?: number;
      })[];
    },
  ];
  cancelRefresh: [[token: string], RpcResult];
  replaceServers: [
    [subscriptionId: string, servers: ServerProfile[]],
    RpcResult,
  ];
  addManualServer: [[server: ServerProfile], RpcResult];
  setFavorite: [[id: string, favorite: boolean], RpcResult];
  selectServer: [[id: string], RpcResult];
  saveXrayOptions: [
    [options: XrayOptions<string>],
    RpcResult & {restarted?: boolean},
  ];
  saveXrayRoutingRule: [
    [index: number, rule: ExistingRoutingRule],
    RpcResult & {restarted?: boolean},
  ];
  setProvider: [[provider: Provider], RpcResult];
  serviceAction: [[action: 'restart'], RpcResult];
  setAutostart: [[enabled: boolean], RpcResult];
  setProtection: [
    [
      strictDns: boolean,
      killSwitch: boolean,
      monitor: boolean,
      fallback: string,
    ],
    RpcResult,
  ];
  setRouterProxy: [[enabled: boolean], RpcResult];
  setPublicIp: [[enabled: boolean], RpcResult];
  setTunnelStats: [[enabled: boolean], RpcResult];
  setPackageUpdates: [[mode: string, prereleases: boolean], RpcResult];
  packageChange: [
    [action: 'update' | 'rollback' | 'check-update' | 'update-online'],
    RpcResult,
  ];
  setAutoUpdate: [[enabled: boolean, hours: number], RpcResult];
  internetTest: [
    [],
    RpcResult & {
      ok?: boolean;
      detail?: string;
      http_status?: number;
      seconds?: number;
    },
  ];
  testLatency: [[id: string], RpcResult & {latency?: number | null}];
  firefoxStatus: [[], FirefoxStatus];
  firefoxLocations: [[], FirefoxLocations];
  firefoxPower: [[on: boolean], RpcResult];
  firefoxSignIn: [[email: string, password: string], SignInStatus];
  firefoxSignInStatus: [[id: string], SignInStatus];
  firefoxSignInAnswer: [[id: string, value: string], RpcResult];
  firefoxSelectLocation: [[country: string], RpcResult];
};
/** Subset of LuCI's RPC module used to bind Vasle calls. */
export interface LuCIRpc {
  declare<Args extends unknown[], Result>(options: {
    object: string;
    method: string;
    params: string[];
    expect: object;
  }): (...args: Args) => Promise<Result>;
}
type ParameterNames<Args extends unknown[]> = {[Key in keyof Args]: string};

/** Binds LuCI RPC calls using the Vasle method contracts. */
export function createApi(rpc: LuCIRpc) {
  function call<Method extends keyof RpcMethods>(
    method: Method,
    ...params: ParameterNames<RpcMethods[Method][0]>
  ) {
    const invoke = rpc.declare<RpcMethods[Method][0], RpcMethods[Method][1]>({
      object: 'luci.vasle',
      method,
      params,
      expect: {},
    });
    return async (...args: RpcMethods[Method][0]) => {
      const response = await invoke(...args);
      if (
        !response ||
        typeof response !== 'object' ||
        Array.isArray(response)
      ) {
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
    setProtection: call(
      'setProtection',
      'strict_dns',
      'kill_switch',
      'monitor',
      'fallback'
    ),
    setRouterProxy: call('setRouterProxy', 'enabled'),
    setPublicIp: call('setPublicIp', 'enabled'),
    setTunnelStats: call('setTunnelStats', 'enabled'),
    setPackageUpdates: call('setPackageUpdates', 'mode', 'prereleases'),
    packageChange: call('packageChange', 'action'),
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
