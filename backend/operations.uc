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
