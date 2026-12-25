const { test } = require('node:test');
const assert = require('node:assert');
const { execute, loadDist } = require('./helpers');

const { SquidRouter } = loadDist('squid/dist/nodes/SquidRouter/SquidRouter.node.js');
const { toBaseUnits } = loadDist('squid/dist/nodes/SquidRouter/client.js');

const USDC = '0xaf88d065e77c8cC2239327C5EDb3A432268e5831';
const info = {
	chains: [{ chainId: '42161' }, { chainId: '56' }],
	tokens: [{ chainId: '42161', address: USDC, decimals: 6 }],
};

const route = {
	operation: 'route',
	sender: '0x1',
	recipient: '0x2',
	sourceChain: 42161,
	sourceToken: USDC.toLowerCase(),
	targetChain: '56',
	targetToken: '0x3',
	amount: 0.1,
	slippage: 1,
};

test('converts amounts without rounding', () => {
	assert.strictEqual(toBaseUnits('0.1', 18), '100000000000000000');
	assert.strictEqual(toBaseUnits(0.0000001, 18), '100000000000');
	assert.strictEqual(toBaseUnits('123456789.123456', 6), '123456789123456');
	assert.strictEqual(toBaseUnits('5.10', 1), '51');
	for (const [amount, decimals] of [
		['0', 18],
		['-1', 18],
		['', 18],
		['1e3', 18],
		['0.1234567', 6],
	]) {
		assert.throws(() => toBaseUnits(amount, decimals), undefined, amount);
	}
});

test('builds a route with the decimals of the token', async () => {
	const requests = [];
	const output = await execute(new SquidRouter(), {
		parameters: route,
		input: [{ json: {} }, { json: {} }],
		async httpRequest(options, credentialType) {
			assert.strictEqual(credentialType, 'squidApi');
			requests.push(options);
			return options.url === '/sdk-info'
				? { body: info, headers: {} }
				: { body: { route: { quoteId: 'q' } }, headers: { 'x-request-id': 'r' } };
		},
	});
	assert.deepStrictEqual(
		requests.map(({ url }) => url),
		['/sdk-info', '/route', '/route'],
	);
	assert.strictEqual(requests[1].body.fromAmount, '100000');
	assert.strictEqual(requests[1].body.fromChain, '42161');
	assert.deepStrictEqual(output[1], {
		json: { route: { quoteId: 'q' }, requestId: 'r' },
		pairedItem: { item: 1 },
	});
});

test('rejects a token that Squid does not know', async () => {
	await assert.rejects(
		execute(new SquidRouter(), {
			parameters: { ...route, sourceToken: '0xdead' },
			httpRequest: async () => ({ body: info, headers: {} }),
		}),
		/does not support the token 0xdead/,
	);
});

test('gets the status of a swap', async () => {
	const [{ json }] = await execute(new SquidRouter(), {
		parameters: {
			operation: 'status',
			transactionId: '0xabc',
			requestId: 'r',
			sourceChain: '42161',
			targetChain: '56',
			options: { quoteId: 'q' },
		},
		async httpRequest({ url, qs }) {
			assert.strictEqual(url, '/status');
			assert.deepStrictEqual(qs, {
				transactionId: '0xabc',
				requestId: 'r',
				fromChainId: '42161',
				toChainId: '56',
				quoteId: 'q',
			});
			return { body: { squidTransactionStatus: 'success' }, headers: {} };
		},
	});
	assert.strictEqual(json.squidTransactionStatus, 'success');
});

test('lists chains up to the limit', async () => {
	const httpRequest = async () => ({ body: info, headers: {} });
	const all = await execute(new SquidRouter(), {
		parameters: { operation: 'chains' },
		httpRequest,
	});
	assert.strictEqual(all.length, 2);
	const limited = await execute(new SquidRouter(), {
		parameters: { operation: 'chains', returnAll: false, limit: 1 },
		httpRequest,
	});
	assert.deepStrictEqual(limited, [{ json: { chainId: '42161' }, pairedItem: { item: 0 } }]);
});
