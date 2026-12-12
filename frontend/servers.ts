import type {ServerSummary} from './rpc';

export interface ServerFilters {
  search: string;
  subscription: string;
  favorites: string;
  sort: string;
}

export function visibleServers(
  servers: ServerSummary[],
  filters: ServerFilters
) {
  const query = filters.search.trim().toLowerCase();
  return servers
    .filter((server) => {
      if (
        filters.subscription &&
        filters.subscription !== server.subscription_id
      )
        return false;
      if (filters.favorites === 'only' && !server.favorite) return false;
      return [server.name, server.address, server.protocol, server.network]
        .join(' ')
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => {
      if (filters.sort === 'latency')
        return (
          (a.latency ?? Infinity) - (b.latency ?? Infinity) ||
          a.name.localeCompare(b.name)
        );
      if (filters.sort === 'protocol')
        return (
          a.protocol.localeCompare(b.protocol) || a.name.localeCompare(b.name)
        );
      return a.name.localeCompare(b.name);
    });
}
