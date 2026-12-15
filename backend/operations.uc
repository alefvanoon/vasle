function packageChange(request) {
	let action = request.args?.action;
	let staged = action in [ 'update', 'rollback' ];
	if (!staged && !(action in [ 'check-update', 'update-online' ]))
		return { error: 'Invalid package action' };
	let cfg = settings();
	if (action != 'check-update' && (cfg.provider != 'direct' || cfg.enabled || managedXrayRunning() || transparentState().state != 'inactive'))
		return { error: 'Disconnect Vasle before changing packages' };
	if (!privateTempDirectoryReady())
		return { error: 'Cannot prepare private package status' };
	if (staged) {
		let dir = lstat('/root/vasle-releases/' + action);
		if (!dir || dir.type != 'directory' || dir.uid != 0 || dir.mode != 448)
			return { error: 'Stage a signed release in a private directory first' };
	}
	let state = PRIVATE_TMP_DIR + '/package-state';
	let info = lstat(state);
	if (info && trim(readfile(state) || '') == 'running' && time() - info.mtime < 600)
		return { error: 'A package change is already running' };
	if (!atomicWrite(state, 'running'))
		return { error: 'Cannot record package change' };
	if (staged)
		unlink(PRIVATE_TMP_DIR + '/app-update.json');
	// The package hook reloads rpcd. Run the fixed CLI operation independently.
	if (system(`(trap '' HUP; umask 077; if /usr/bin/vasle ${shellquote(action)}; then result=complete; else result=failed; fi; echo "$result" >${shellquote(state)}) </dev/null >/dev/null 2>&1 &`) != 0) {
		unlink(state);
		return { error: 'Could not start package change' };
	}
	return { result: true };
}

// Acquire once at the RPC boundary. Recovery and provider switches call
// internal functions directly and retain the same lock throughout rollback.
function exclusiveOperation(action) {
	return function(request) {
		let handle = open('/etc/vasle', 're');
		if (!handle)
			return { error: 'Cannot open Vasle settings directory', code: 'storage' };
		let result;
		try {
			if (!handle.lock('xn'))
				result = { error: 'Another Vasle operation is running. Retry shortly.', code: 'busy' };
			else
				result = action(request);
		}
		catch (e) {
			result = { error: 'Vasle operation interrupted. Check service status before retrying.', code: 'interrupted' };
		}
		handle.close();
		return result;
	};
}
