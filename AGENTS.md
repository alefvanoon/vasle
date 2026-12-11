# Vasle contributor and agent instructions

## Scope and safety

- This repository is being prepared for Vasle, an OpenWrt Xray manager. Keep changes local unless the owner explicitly authorizes remote publication.
- Never connect to or modify the owner's live router during this project. Use sanitized fixtures, host tests, and isolated OpenWrt environments only.
- Do not push commits, publish GitHub releases, change GitHub repository settings, or rewrite Git history without explicit authorization.
- Preserve the tracked router backup at `backups/router-prechange-20261210.tar.gz`; never display or package its contents. It is not safe for public distribution. A history-removal plan requires owner approval because the archive is in the initial commit.
- Never include live subscriptions, server UUIDs, credentials, private keys, router configuration, logs, or local workstation data in examples, tests, packages, or CI artifacts.

## Product constraints

- Use OpenWrt-native LuCI, rpcd/ubus, Ucode, UCI, procd, firewall4/nftables, and POSIX shell where practical.
- Keep Xray, transparent proxy, DNS, and firewall ownership explicit. Modify only Vasle-owned state; preserve unrelated network configuration.
- Do not enable traffic interception before a valid server is selected and the user enables Vasle.
- Make the migration from legacy `vpn_manager` state idempotent and preserve the old data until the new installation is validated.
- Keep Vasle app updates, Xray updates, and subscription refreshes as independent operations.
- Use one authoritative version source and one shared update/install implementation.
- Validate generated Xray configuration before activation and retain a tested recovery path.
- Mark compatibility and hardware-only requirements honestly; never infer support from a successful package build alone.

## Repository workflow

- Read `DEVELOPMENT_PROGRESS.md` and `RELEASE_CHECKLIST.md` before taking work.
- Assign non-overlapping file ownership to concurrent workstreams. The integration lead owns shared RPC/data contracts, versioning, migration, and final acceptance.
- Add regression tests for fixed defects. Run the relevant tests and report exact commands/results.
- Do not claim OpenWrt integration or security checks passed unless they were actually run in an isolated compatible environment.
- Keep documentation aligned with executable behavior. Avoid generated IPKs, router backups, and private runtime data in tracked source.
- Use the origin repository only as metadata; do not fetch, push, publish, or change it unless explicitly authorized.
