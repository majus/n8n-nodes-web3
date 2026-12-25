const { after, before, test } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { Interface, Transaction, Wallet } = require('ethers');
const { execute, loadDist } = require('./helpers');

const { Ethereum } = loadDist('ethereum/dist/nodes/Ethereum/Ethereum.node.js');

const PRIVATE_KEY = `0x${'11'.repeat(32)}`;
const RECIPIENT = '0xb14B3Fc37821BD26eF98354F9637c440d04BE667';
const SENDER = new Wallet(PRIVATE_KEY).address;
const ABI = ['function transfer(address to, uint256 amount) returns (bool)'];

let server;
let rpc;
let broadcasts;
let receiptStatus;
let unavailable;

const block = {
	number: '0x10',
	hash: `0x${'aa'.repeat(32)}`,
	parentHash: `0x${'bb'.repeat(32)}`,
	timestamp: '0x65000000',
	nonce: '0x0000000000000000',
	difficulty: '0x0',
	gasLimit: '0x1c9c380',
	gasUsed: '0x0',
	miner: `0x${'00'.repeat(20)}`,
	extraData: '0x',
	baseFeePerGas: '0x3b9aca00',
	transactions: [],
};

const methods = {
	eth_chainId: () => '0x7a69',
	eth_blockNumber: () => '0x11',
	eth_getTransactionCount: () => '0x5',
	eth_estimateGas: () => '0x5208',
	eth_gasPrice: () => '0x3b9aca00',
	eth_maxPriorityFeePerGas: () => '0x3b9aca00',
	eth_getBlockByNumber: () => block,
	eth_sendRawTransaction([raw]) {
		broadcasts.push(raw);
		return Transaction.from(raw).hash;
	},
	eth_getTransactionReceipt: ([hash]) => ({
		transactionHash: hash,
		transactionIndex: '0x0',
		blockHash: block.hash,
		blockNumber: '0x10',
		from: SENDER,
		to: RECIPIENT,
		contractAddress: null,
		cumulativeGasUsed: '0x5208',
		gasUsed: '0x5208',
		effectiveGasPrice: '0x3b9aca00',
		logs: [],
		logsBloom: `0x${'00'.repeat(256)}`,
		status: receiptStatus,
		type: '0x2',
	}),
};

before(async () => {
	server = http.createServer(async (request, response) => {
		let body = '';
		for await (const chunk of request) body += chunk;
		const calls = [JSON.parse(body)].flat();
		if (calls.some(({ method }) => method === unavailable)) return request.socket.destroy();
		const results = calls.map(({ id, method, params }) => ({
			jsonrpc: '2.0',
			id,
			...(methods[method]
				? { result: methods[method](params) }
				: { error: { code: -32601, message: `No ${method}` } }),
		}));
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify(Array.isArray(JSON.parse(body)) ? results : results[0]));
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	rpc = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
	server.close();
	server.closeAllConnections();
});

function run(parameters, options = {}) {
	broadcasts = [];
	receiptStatus = '0x1';
	return execute(new Ethereum(), {
		parameters: {
			chain: 'custom',
			rpc,
			recipient: RECIPIENT,
			value: '0.0001',
			dataSource: 'none',
			...parameters,
		},
		credentials: { privateKey: PRIVATE_KEY },
		...options,
	});
}

test('signs a transaction without sending it', async () => {
	const [{ json, pairedItem }] = await run({ operation: 'sign' });
	const transaction = Transaction.from(json.signedTransaction);
	assert.strictEqual(transaction.from, SENDER);
	assert.strictEqual(transaction.to, RECIPIENT);
	assert.strictEqual(transaction.chainId, 31337n);
	assert.strictEqual(transaction.nonce, 5);
	assert.strictEqual(transaction.value, 100000000000000n);
	assert.strictEqual(transaction.gasLimit, 21000n);
	assert.deepStrictEqual(pairedItem, { item: 0 });
	assert.strictEqual(broadcasts.length, 0);
	assert.doesNotThrow(() => JSON.stringify(json));
});

test('sends a contract call and waits for the receipt', async () => {
	const [{ json }] = await run({
		operation: 'send',
		value: '0',
		dataSource: 'contract',
		contractAbi: JSON.stringify(JSON.parse(new Interface(ABI).formatJson())),
		contractMethod: 'transfer',
		contractArgs: { items: [{ value: RECIPIENT }, { value: '1000000000000000000000' }] },
		options: { gasLimit: 60000, nonce: 0 },
	});
	const transaction = Transaction.from(broadcasts[0]);
	assert.strictEqual(transaction.nonce, 0);
	assert.strictEqual(transaction.gasLimit, 60000n);
	assert.deepStrictEqual(
		[...new Interface(ABI).decodeFunctionData('transfer', transaction.data)],
		[RECIPIENT, 10n ** 21n],
	);
	assert.strictEqual(json.hash, transaction.hash);
	assert.strictEqual(json.receipt.status, 1);
	assert.doesNotThrow(() => JSON.stringify(json));
});

test('broadcasts exactly the signed transaction', async () => {
	const [{ json: signed }] = await run({ operation: 'sign' });
	const [{ json }] = await run({
		operation: 'broadcast',
		signedTransaction: signed.signedTransaction,
		options: { confirmations: 0 },
	});
	assert.deepStrictEqual(broadcasts, [signed.signedTransaction]);
	assert.deepStrictEqual(json, { hash: signed.hash });
});

test('refuses to broadcast a transaction signed for another chain', async () => {
	const signedTransaction = await new Wallet(PRIVATE_KEY).signTransaction({
		chainId: 1,
		to: RECIPIENT,
		gasLimit: 21000,
		gasPrice: 1,
		nonce: 0,
	});
	await assert.rejects(
		run({ operation: 'broadcast', signedTransaction }),
		/signed for chain 1, not for chain 31337/,
	);
	assert.strictEqual(broadcasts.length, 0);
});

test('reports a reverted transaction with its hash', async () => {
	const promise = run({ operation: 'send', options: { nonce: 0 } });
	receiptStatus = '0x0';
	await assert.rejects(promise, /The transaction 0x[0-9a-f]{64} was reverted/);
});

test('keeps the hash in the error if the endpoint fails after sending', async () => {
	unavailable = 'eth_getTransactionReceipt'; // The connection is dropped, as in an outage
	try {
		await assert.rejects(
			run({ operation: 'send', options: { nonce: 0, timeoutSeconds: 1 } }),
			/The transaction 0x[0-9a-f]{64} was sent but not confirmed/,
		);
	} finally {
		unavailable = undefined;
	}
});

test('fails instead of retrying forever if the custom RPC endpoint is down', async () => {
	const [{ json }] = await run(
		{ operation: 'sign', rpc: 'http://127.0.0.1:1/secret-key' },
		{ continueOnFail: true },
	);
	assert.match(json.error, /not usable/);
	assert.doesNotMatch(json.error, /secret-key/);
});

test('checks the credential locally', async () => {
	const { privateKeyTest } = new Ethereum().methods.credentialTest;
	const ok = await privateKeyTest.call({}, { data: { privateKey: PRIVATE_KEY } });
	assert.deepStrictEqual(ok, { status: 'OK', message: `The key belongs to ${SENDER}` });
	const bad = await privateKeyTest.call({}, { data: { privateKey: '0x1234' } });
	assert.strictEqual(bad.status, 'Error');
});
