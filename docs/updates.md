# Update status

The current code does not provide a supported Vasle application updater or Xray updater. Subscription refresh is a separate legacy feature; it must not be presented as a software update.

A supported updater must:

- Stage artifacts before installation and verify a trusted manifest/signature or equivalent authenticated release metadata.
- Keep application, Xray Core, and subscription refresh operations separate.
- Respect package ownership and never overwrite a package-managed Xray binary.
- Serialize long-running operations, preserve settings, report durable progress, and validate service health.
- Keep automatic installation disabled by default and state rollback limits honestly.

No update or rollback path is currently verified. Do not run ad hoc update scripts against a production router.
