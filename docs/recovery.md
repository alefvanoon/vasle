# Backup, recovery, and removal status

The legacy VPN Manager migration helper is implemented and host-tested with mocked UCI/jsonfilter commands. It validates profiles, retains private source snapshots, imports selected preferences, and never starts network services. The package hook records `complete` or `failed` in `/etc/vasle/migration-status`; the installer checks that result when legacy files are present. Its package upgrade hook has not been tested on OpenWrt.

`vasle backup` creates a private archive containing only the Vasle UCI file, profile database and optional generated Xray configuration. Migration snapshots, temporary candidates and unrelated files are excluded. Protect this archive as a credential. Uninstall preserves user data by default. `--purge` explicitly deletes it.

`vasle check-backup FILE` checks the same narrow format before any extraction. The raw header reader checks names, regular file types, checksums, duplicates, padding and size limits (64 KiB for UCI, 4 MiB for profiles and 1 MiB for Xray). Older backups containing directory records or other entries are rejected. This check cannot prove the identity of the archive creator or validate the settings inside.

## Restore a trusted local backup

Keep the archive and its sibling `.sha256` receipt together under `/root/vasle-backups`. Both files must be owned by root with mode 0600 in the root-owned 0700 directory. The receipt detects accidental changes. Anyone able to replace both files can forge it. Never import an untrusted archive.

Switch to Direct, disable Vasle, stop managed Xray and finish any refresh or pending UCI edits. Run `vasle restore FILE` with the absolute path printed by `vasle backup`. The reader examines raw tar headers and writes only known regular files into a private directory.

Restore checks profiles and selection, parses staged UCI settings and tests any included Xray configuration before replacing files. It forces Direct mode with interception and autoconnect off. Review settings before reconnecting.

A detected replacement or cron failure triggers rollback. If rollback fails, preserve the private directory named in the error for manual recovery. Power loss and forced termination can interrupt replacement across files.

Offline OpenWrt APK fixtures exercised restore, tamper rejection, invalid Xray rejection and rollback after a cron failure. Full release package transactions, purge and network recovery remain unverified.
