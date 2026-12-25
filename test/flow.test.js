const { test } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { execute, loadDist } = require('./helpers');

const { Flow } = loadDist('flow/dist/nodes/Flow/Flow.node.js');
const { decodeValue, encodeArgument } = loadDist('flow/dist/nodes/Flow/cadence.js');
const { encodeEnvelope, getPublicKey } = loadDist('flow/dist/nodes/Flow/transaction.js');
const { resolveTemplate } = loadDist('flow/dist/nodes/Flow/flix.js');

const ADDRESS = '0xae491da231ebeebc';
const BLOCK_ID = '044d398652cf7dfa91da6e724711f8a677378912f0b432d8fccf5a1575683d33';
const PRIVATE_KEY = '11'.repeat(32);
const CADENCE =
	'transaction(amount: UFix64, to: Address, memo: String?) {\n  prepare(signer: &Account) {}\n}';

const template = {
	f_type: 'InteractionTemplate',
	f_version: '1.1.0',
	data: {
		cadence: { body: `import "FlowToken"\n${CADENCE}` },
		dependencies: [
			{
				contracts: [
					{
						contract: 'FlowToken',
						networks: [{ network: 'testnet', address: '0x7e60df042a9c0868' }],
					},
				],
			},
		],
		// Deliberately out of order
		parameters: [
			{ label: 'memo', index: 2, type: 'String?' },
			{ label: 'amount', index: 0, type: 'UFix64' },
			{ label: 'to', index: 1, type: 'Address' },
		],
	},
};

const base64 = (value) => Buffer.from(value).toString('base64');
const fromBase64 = (value) => Buffer.from(value, 'base64').toString();

test('encodes the transaction envelope like @onflow/sdk', () => {
	const envelope = encodeEnvelope({
		cadence: CADENCE,
		args: [
			encodeArgument('UFix64', '1.50000000'),
			encodeArgument('Address', ADDRESS),
			encodeArgument('String?', ''),
		],
		referenceBlockId: BLOCK_ID,
		gasLimit: 500,
		address: ADDRESS,
		keyId: 2,
		sequenceNumber: 300,
	});
	// SHA3-256 of the output of encodeTransactionEnvelope() in @onflow/sdk 1.7.0
	assert.strictEqual(
		crypto.createHash('sha3-256').update(envelope).digest('hex'),
		'b3e36aefaa4b4860bb438a947246e85f7ba402fca7f10859914aadf37d959f26',
	);
});

test('encodes arguments by their Cadence type', () => {
	const cases = [
		['Int', '-5', { type: 'Int', value: '-5' }],
		['UInt256', '1'.repeat(70), { type: 'UInt256', value: '1'.repeat(70) }],
		['UFix64', '3', { type: 'UFix64', value: '3.0' }],
		['Bool', 'false', { type: 'Bool', value: false }],
		['String?', null, { type: 'Optional', value: null }],
		[
			'[String?]',
			'["a", null]',
			{
				type: 'Array',
				value: [
					{ type: 'Optional', value: { type: 'String', value: 'a' } },
					{ type: 'Optional', value: null },
				],
			},
		],
		[
			'{String: [Int; 1]}',
			{ a: [1] },
			{
				type: 'Dictionary',
				value: [
					{
						key: { type: 'String', value: 'a' },
						value: { type: 'Array', value: [{ type: 'Int', value: '1' }] },
					},
				],
			},
		],
	];
	for (const [type, value, expected] of cases) {
		assert.deepStrictEqual(encodeArgument(type, value), expected, type);
	}
	for (const [type, value] of [
		['UInt8', '-1'],
		['UInt64', 2 ** 60],
		['UFix64', '-1.0'],
		['UFix64', '1.123456789'],
		['Bool', 'yes'],
		['Address', 'nope'],
		['[Int; 2]', '[1]'],
		['String', undefined],
		['&Account', 'x'],
	]) {
		assert.throws(() => encodeArgument(type, value), undefined, `${type} ${value}`);
	}
});

test('decodes composite values', () => {
	const string = (value) => ({ type: 'String', value });
	assert.deepStrictEqual(
		decodeValue({
			type: 'Struct',
			value: {
				id: 'S',
				fields: [
					{ name: 'none', value: { type: 'Optional', value: null } },
					{ name: 'some', value: { type: 'Optional', value: { type: 'UInt64', value: '7' } } },
					{ name: 'list', value: { type: 'Array', value: [{ type: 'Bool', value: true }] } },
					{
						name: 'map',
						value: { type: 'Dictionary', value: [{ key: string('k'), value: string('v') }] },
					},
				],
			},
		}),
		{ none: null, some: '7', list: [true], map: { k: 'v' } },
	);
});

test('resolves templates for a network', () => {
	const { cadence, parameters } = resolveTemplate(template, 'testnet');
	assert.ok(cadence.startsWith('import FlowToken from 0x7e60df042a9c0868\n'));
	assert.deepStrictEqual(
		parameters.map(({ label }) => label),
		['amount', 'to', 'memo'],
	);
	assert.throws(() => resolveTemplate(template, 'mainnet'), /no mainnet address/);
	const legacy = {
		f_version: '1.0.0',
		data: {
			cadence: 'import FlowToken from 0xFLOW',
			dependencies: { '0xFLOW': { FlowToken: { mainnet: { address: '0x1' } } } },
			arguments: { b: { index: 1, type: 'Int' }, a: { index: 0, type: 'Bool' } },
		},
	};
	assert.deepStrictEqual(resolveTemplate(legacy, 'mainnet'), {
		cadence: 'import FlowToken from 0x1',
		parameters: [
			{ index: 0, type: 'Bool' },
			{ index: 1, type: 'Int' },
		],
	});
});

test('runs a script', async () => {
	const output = await execute(new Flow(), {
		parameters: {
			operation: 'query',
			network: 'testnet',
			template: JSON.stringify(template),
			options: { argsField: 'args' },
		},
		input: [{ json: { args: ['1', ADDRESS, 'hi'] } }],
		async httpRequest({ baseURL, url, body }) {
			assert.strictEqual(baseURL + url, 'https://rest-testnet.onflow.org/v1/scripts');
			assert.deepStrictEqual(
				body.arguments.map((arg) => JSON.parse(fromBase64(arg)).type),
				['UFix64', 'Address', 'Optional'],
			);
			return base64('{"type":"UFix64","value":"4.2"}\n');
		},
	});
	assert.deepStrictEqual(output, [{ json: { result: '4.2' }, pairedItem: { item: 0 } }]);
});

/** Simulates the Flow Access API for one account. */
function accessNode({ publicKey, result }) {
	const sent = [];
	return {
		sent,
		async httpRequest({ url, body }) {
			if (url === `/accounts/${ADDRESS}`) {
				return {
					keys: [
						{
							index: '1',
							public_key: `0x${publicKey}`,
							signing_algorithm: 'ECDSA_P256',
							hashing_algorithm: 'SHA3_256',
							sequence_number: '9',
							revoked: false,
						},
					],
				};
			}
			if (url === '/blocks') return [{ header: { id: BLOCK_ID } }];
			if (url === '/transactions') {
				sent.push(body);
				return { id: 'abc' };
			}
			if (url === '/transaction_results/abc') return result;
			throw new Error(`Unexpected request to ${url}`);
		},
	};
}

const mutation = {
	parameters: {
		operation: 'mutate',
		network: 'testnet',
		template,
		options: {
			argsList: { items: [{ value: '1.0' }, { value: ADDRESS }, { value: '' }] },
			gasLimit: 700,
		},
	},
	credentials: { address: ADDRESS, keyId: 1, privateKey: PRIVATE_KEY },
};

test('signs, sends and awaits a transaction', async () => {
	const publicKey = getPublicKey(PRIVATE_KEY, 'ECDSA_P256');
	const node = accessNode({
		publicKey,
		result: { block_id: 'b', status: 'Sealed', status_code: 0, error_message: '', events: [] },
	});
	const [{ json }] = await execute(new Flow(), { ...mutation, httpRequest: node.httpRequest });
	assert.strictEqual(json.transactionId, 'abc');
	assert.strictEqual(json.status, 'SEALED');

	const [body] = node.sent;
	const message = encodeEnvelope({
		cadence: fromBase64(body.script),
		args: body.arguments.map((arg) => JSON.parse(fromBase64(arg))),
		referenceBlockId: body.reference_block_id,
		gasLimit: Number(body.gas_limit),
		address: body.payer,
		keyId: Number(body.proposal_key.key_index),
		sequenceNumber: Number(body.proposal_key.sequence_number),
	});
	const point = (hex) => Buffer.from(hex, 'hex').toString('base64url');
	const key = crypto.createPublicKey({
		format: 'jwk',
		key: {
			kty: 'EC',
			crv: 'P-256',
			x: point(publicKey.slice(0, 64)),
			y: point(publicKey.slice(64)),
		},
	});
	const signature = Buffer.from(body.envelope_signatures[0].signature, 'base64');
	assert.ok(crypto.verify('sha3-256', message, { key, dsaEncoding: 'ieee-p1363' }, signature));
	assert.strictEqual(body.gas_limit, '700');
});

test('reports a failed transaction with its ID', async () => {
	const node = accessNode({
		publicKey: getPublicKey(PRIVATE_KEY, 'ECDSA_P256'),
		result: { block_id: 'b', status: 'Sealed', status_code: 1, error_message: 'panic', events: [] },
	});
	await assert.rejects(
		execute(new Flow(), { ...mutation, httpRequest: node.httpRequest }),
		/abc failed: panic/,
	);
});

test('does not send a transaction if the key does not match the account', async () => {
	const node = accessNode({ publicKey: '00'.repeat(64) });
	const [{ json }] = await execute(new Flow(), {
		...mutation,
		httpRequest: node.httpRequest,
		continueOnFail: true,
	});
	assert.match(json.error, /does not match key 1/);
	assert.strictEqual(node.sent.length, 0);
});
