# Updates and rollback

## GitHub updates

GitHub updates are available starting with v0.1.2. Users of v0.1.1 and earlier need one manual upgrade to a release that includes the updater.

Open **Settings → Vasle package** with the `vasle-package` write grant. Choose **Check for updates** at any time. To install, disconnect Vasle, finish subscription refreshes and select **Update from GitHub**. LuCI may reload. Verify the installed version after reconnecting.

Choose a schedule under **Vasle updates** and select **Save update settings**.

- **Manual only** is the default. Vasle makes no scheduled release checks.
- **Check daily** shows the result in Settings without installing.
- **Install daily when disconnected** checks at the same time and installs a newer compatible release only in Direct mode with Vasle disabled and its network rules inactive. An active connection stays up. Deferred updates wait for the next daily check or manual installation.

Both daily modes use cron at 04:37 router time. Results are stored until reboot. **Include GitHub prereleases** is off by default and applies to manual and scheduled checks. Save channel changes before checking.

From a root shell, use `vasle check-update` to check or `vasle update --online` to check again and install. The updater looks at the first 30 releases returned by GitHub for `alefvanoon/vasle`. It selects the highest numeric `vMAJOR.MINOR.PATCH` with assets for the exact OpenWrt release and package manager. Discovery checks filenames. Installation verifies the signed manifest against the pinned usign key, the package SHA-256 and, for APK, the publisher signature. It uses the installed helper and the same resource checks and settings backup as staged updates. No subscription refresh or Xray upgrade is requested.

If an upgrade fails, inspect the CLI output, installed version, dependencies and available storage before retrying. Switch to **Manual only** before rolling back to avoid reinstalling the newer version on schedule.

## Staged updates and rollback

For isolated testing, disconnect Vasle, stop managed Xray and finish any subscription job. Make a private backup. Verify the publisher keys independently before staging any release. The installed package must include the new helper and package-managed Xray must already be present.

1. As root, prepare `/root/vasle-releases/update` for a newer version or `/root/vasle-releases/rollback` for an older version. Both the parent and action directories must be root-owned with mode 0700. Use only stable three-part versions.
2. Put the matching release manifest, package and public key in the action directory. Keep their published names. Each file must be root-owned with mode 0600. The installer rejects symlinks. APK requires `vasle-apk.pem` and a publisher-signed APK. IPK requires `vasle-usign.pub` and the manifest's detached `.sig` file. See [release metadata](releasing.md#installer-metadata).
3. Run `vasle update` or `vasle rollback`. Alternatively, use **Settings → Vasle package** with the separate `vasle-package` write grant. The CLI runs a private copy of the packaged installer under the Vasle operation lock.
4. Reopen Settings after rpcd reloads and verify `vasle version` and the installed package version. LuCI records the last requested job's status in private temporary storage until reboot. A request acknowledgement only means that the worker was launched.

The installer checks the package digest and pinned signing key, saves existing settings and uses the native package manager. Rollback requires staging the older release explicitly. It changes the package version and does not undo data migrations. Interrupted package transactions may require manual recovery. Keep access to the console and backups.

Disposable APKs signed with a fixture key exercised upgrades, downgrades and rejection of a changed key. The real publisher packages, IPK path, rpcd permissions, power interruption and end-to-end LuCI operation remain unverified. Online discovery and signature checks have host fixture coverage. Automatic installation still needs isolated OpenWrt validation. Xray updates are unavailable.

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
