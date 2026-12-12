# Updates and rollback

## Signed Vasle packages

For isolated testing, disconnect Vasle, stop managed Xray and finish any subscription job. Make a private backup. Verify the publisher keys independently before staging any release. The installed package must include the new helper and package-managed Xray must already be present.

1. As root, prepare `/root/vasle-releases/update` for a newer version or `/root/vasle-releases/rollback` for an older version. Both the parent and action directories must be root-owned with mode 0700. Use only stable three-part versions.
2. Put the matching release manifest, package and public key in the action directory. Keep their published names. Each file must be root-owned with mode 0600. The installer rejects symlinks. APK requires `vasle-apk.pem` and a publisher-signed APK. IPK requires `vasle-usign.pub` and the manifest's detached `.sig` file. See [release metadata](releasing.md#installer-metadata).
3. Run `vasle update` or `vasle rollback`. Alternatively, use **Settings → Vasle package** with the separate `vasle-package` write grant. LuCI can request only these two operations. The CLI runs a private copy of the packaged installer under the Vasle operation lock.
4. Reopen Settings after rpcd reloads and verify `vasle version` and the installed package version. LuCI records the last requested job's status in private temporary storage until reboot. A request acknowledgement only means that the worker was launched.

The installer checks the package digest and pinned signing key, saves existing settings and uses the native package manager. Rollback requires staging the older release explicitly. It changes the package version and does not undo data migrations. Interrupted package transactions may require manual recovery. Keep access to the console and backups.

Disposable APKs signed with a fixture key exercised upgrades, downgrades and rejection of a changed key. The real publisher packages, IPK path, rpcd permissions, power interruption and end-to-end LuCI operation remain unverified. Automatic release discovery and Xray updates are unavailable.

## Subscription refresh

LuCI and cron share one background worker. Pasted feeds are processed immediately. Online refresh calls return a job token. LuCI polls `refreshProgress` and offers cancellation while the job runs. Cancelling prevents further commits and leaves completed subscriptions in place. A download already in progress may finish before the worker exits.

The job lives in private temporary storage and expires on reboot. After 90 seconds without progress a new job can start. Refresh keeps the previous server list when no valid profiles remain, the subscription URL changed, or replacing the selection would disrupt an active connection. Choose a different server before removing the active one.

The worker still needs an end-to-end OpenWrt test covering rpcd, cron and a controlled feed.

A supported updater must:

- Stage artifacts before installation and verify a trusted manifest/signature or equivalent authenticated release metadata.
- Keep application, Xray Core, and subscription refresh operations separate.
- Respect package ownership and never overwrite a package-managed Xray binary.
- Serialize long-running operations, preserve settings, report durable progress, and validate service health.
- Keep automatic installation disabled by default and state rollback limits honestly.

Keep experimental package changes confined to disposable test systems.
