# Update status

The current code does not provide a supported Vasle application updater or Xray updater. Subscription refresh runs separately. LuCI and cron share one background worker. Pasted feeds are processed immediately. Online refresh calls return a job token. LuCI polls `refreshProgress` and offers cancellation while the job runs. Cancelling prevents further commits and leaves completed subscriptions in place. A download already in progress may finish before the worker exits.

The job lives in private temporary storage and expires on reboot. After 90 seconds without progress a new job can start. Refresh keeps the previous server list when no valid profiles remain, the subscription URL changed, or replacing the selection would disrupt an active connection. Choose a different server before removing the active one.

The worker still needs an end-to-end OpenWrt test covering rpcd, cron and a controlled feed.

A supported updater must:

- Stage artifacts before installation and verify a trusted manifest/signature or equivalent authenticated release metadata.
- Keep application, Xray Core, and subscription refresh operations separate.
- Respect package ownership and never overwrite a package-managed Xray binary.
- Serialize long-running operations, preserve settings, report durable progress, and validate service health.
- Keep automatic installation disabled by default and state rollback limits honestly.

No update or rollback path is currently verified. Do not run ad hoc update scripts against a production router.
