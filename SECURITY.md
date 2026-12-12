# Security policy

## Support status

Vasle has no stable release and no supported deployment versions yet. The current code is an engineering prerelease and must not be used to protect production traffic. The compatibility matrix records unverified targets.

## Reporting a vulnerability

Please do not publish exploit details, credentials, subscription URLs, server identifiers, or router backups in a public issue. Once GitHub private vulnerability reporting is enabled for the repository, use **Security → Report a vulnerability**. If that option is unavailable, contact the repository owner privately before publishing details; do not use a public issue for an undisclosed vulnerability.

There is no response-time SLA or supported-version promise before a stable release exists. Include the affected commit or release, OpenWrt release/target, a concise impact description, and sanitized reproduction steps. Do not include real subscription links, UUIDs, passwords, private keys, public IPs, or unredacted logs.

## User data and safe testing

Treat imported profiles, subscription feeds, update metadata, and backups as untrusted input. Never test network interception or rollback on a personal production router. Use isolated OpenWrt environments and sanitized fixtures. Follow [AGENTS.md](AGENTS.md) and the [development guide](docs/development.md).

## Release security requirements

Before a release, the maintainers must review source and history for private router material, enable repository secret scanning and push protection where available, verify package/update artifacts, and publish a supported-version policy. Secret-scanning alerts must be handled without copying secret values into issues or CI logs.

If a backup or credential has appeared in public history, treat it as exposed. Restrict access, revoke and replace affected credentials, and contact the maintainer privately. Deleting a file from the latest commit leaves earlier copies reachable. Do not attach the file or its contents to a report.
