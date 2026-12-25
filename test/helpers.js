const path = require('node:path');

const packagesDir = path.resolve(__dirname, '..', 'packages');

/** Loads a compiled module of a package. */
function loadDist(file) {
	return require(path.join(packagesDir, file));
}

/** Runs a node with a minimal stand-in for the n8n execution context. */
async function execute(
	nodeType,
	{ parameters, input = [{ json: {} }], credentials, httpRequest, continueOnFail = false },
) {
	const node = {
		id: '1',
		name: 'Test',
		type: 'test',
		typeVersion: 1,
		position: [0, 0],
		parameters,
	};
	const [output] = await nodeType.execute.call({
		getInputData: () => input,
		getNode: () => node,
		continueOnFail: () => continueOnFail,
		getCredentials: async () => credentials,
		getNodeParameter(name, itemIndex, fallback) {
			const value = name in parameters ? parameters[name] : fallback;
			if (value === undefined) throw new Error(`Missing parameter ${name}`);
			return typeof value === 'function' ? value(itemIndex) : value;
		},
		helpers: {
			httpRequest,
			async httpRequestWithAuthentication(credentialType, options) {
				return await httpRequest(options, credentialType);
			},
		},
	});
	return output;
}

module.exports = { execute, loadDist, packagesDir };
