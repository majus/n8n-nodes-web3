import type { IDataObject, IExecuteFunctions, IHttpRequestOptions, JsonObject } from 'n8n-workflow';
import { NodeApiError, sleep } from 'n8n-workflow';
import { decodeValue, sansPrefix, withPrefix } from './cadence';
import type { HashingAlgorithm, SigningAlgorithm } from './transaction';
import { encodeEnvelope, getPublicKey, isSupportedKey, signMessage } from './transaction';
import type { CadenceValue, FlowAccount, FlowNetwork } from './types';

const POLL_INTERVAL_MS = 1000;
const SEAL_TIMEOUT_MS = 120_000;

interface AccountKey {
	index: string;
	public_key: string;
	signing_algorithm: string;
	hashing_algorithm: string;
	sequence_number: string;
	revoked: boolean;
}

interface TransactionResult {
	block_id: string;
	status: string;
	status_code: number;
	error_message: string;
	events: Array<{
		type: string;
		transaction_id: string;
		transaction_index: string;
		event_index: string;
		payload: string;
	}>;
}

function toBase64(text: string) {
	return Buffer.from(text, 'utf8').toString('base64');
}

function fromBase64(text: string) {
	return JSON.parse(Buffer.from(text, 'base64').toString('utf8')) as CadenceValue;
}

async function request<T>(
	node: IExecuteFunctions,
	network: FlowNetwork,
	options: Omit<IHttpRequestOptions, 'baseURL'>,
): Promise<T> {
	try {
		return (await node.helpers.httpRequest({
			baseURL: `https://rest-${network}.onflow.org/v1`,
			json: true,
			...options,
		})) as T;
	} catch (error) {
		throw new NodeApiError(node.getNode(), error as JsonObject);
	}
}

export async function runScript(
	node: IExecuteFunctions,
	network: FlowNetwork,
	cadence: string,
	args: CadenceValue[],
): Promise<unknown> {
	const response = await request<string>(node, network, {
		method: 'POST',
		url: '/scripts',
		qs: { block_height: 'sealed' },
		body: {
			script: toBase64(cadence),
			arguments: args.map((arg) => toBase64(JSON.stringify(arg))),
		},
	});
	return decodeValue(fromBase64(response));
}

async function getAccountKey(
	node: IExecuteFunctions,
	network: FlowNetwork,
	account: FlowAccount,
): Promise<AccountKey> {
	const { keys = [] } = await request<{ keys?: AccountKey[] }>(node, network, {
		url: `/accounts/${withPrefix(account.address)}`,
		qs: { block_height: 'sealed', expand: 'keys' },
	});
	const key = keys.find(({ index }) => Number(index) === Number(account.keyId));
	if (!key || key.revoked) {
		throw new Error(
			`The account ${account.address} has no active key ${account.keyId} on ${network}`,
		);
	}
	if (!isSupportedKey(key.signing_algorithm, key.hashing_algorithm)) {
		throw new Error(
			`Keys using ${key.signing_algorithm} with ${key.hashing_algorithm} are not supported`,
		);
	}
	const publicKey = getPublicKey(account.privateKey, key.signing_algorithm as SigningAlgorithm);
	if (sansPrefix(key.public_key).toLowerCase() !== publicKey) {
		throw new Error(
			`The private key does not match key ${account.keyId} of the account ${account.address}`,
		);
	}
	return key;
}

/** Sends a transaction signed by the account and returns its ID without waiting for the result. */
export async function sendTransaction(
	node: IExecuteFunctions,
	network: FlowNetwork,
	account: FlowAccount,
	cadence: string,
	args: CadenceValue[],
	gasLimit: number,
): Promise<string> {
	const key = await getAccountKey(node, network, account);
	const [block] = await request<Array<{ header: { id: string } }>>(node, network, {
		url: '/blocks',
		qs: { height: 'sealed' },
	});
	const address = sansPrefix(account.address);
	const keyId = Number(account.keyId);
	const envelope = encodeEnvelope({
		cadence,
		args,
		referenceBlockId: block.header.id,
		gasLimit,
		address,
		keyId,
		sequenceNumber: Number(key.sequence_number),
	});
	const signature = signMessage(
		envelope,
		account.privateKey,
		key.signing_algorithm as SigningAlgorithm,
		key.hashing_algorithm as HashingAlgorithm,
	);
	const { id } = await request<{ id: string }>(node, network, {
		method: 'POST',
		url: '/transactions',
		body: {
			script: toBase64(cadence),
			arguments: args.map((arg) => toBase64(JSON.stringify(arg))),
			reference_block_id: block.header.id,
			gas_limit: String(gasLimit),
			payer: address,
			proposal_key: {
				address,
				key_index: String(keyId),
				sequence_number: key.sequence_number,
			},
			authorizers: [address],
			payload_signatures: [],
			envelope_signatures: [
				{ address, key_index: String(keyId), signature: signature.toString('base64') },
			],
		},
	});
	return id;
}

export async function waitForSeal(
	node: IExecuteFunctions,
	network: FlowNetwork,
	transactionId: string,
): Promise<IDataObject> {
	const deadline = Date.now() + SEAL_TIMEOUT_MS;
	while (Date.now() < deadline) {
		let result: TransactionResult | undefined;
		try {
			result = await request<TransactionResult>(node, network, {
				url: `/transaction_results/${transactionId}`,
			});
		} catch {
			// The transaction is already sent, so a failed status request must not fail the item.
			result = undefined;
		}
		const status = result?.status.toUpperCase();
		if (status === 'EXPIRED') {
			throw new Error(`The transaction ${transactionId} expired`);
		}
		if (result && status === 'SEALED') {
			if (result.error_message) {
				throw new Error(`The transaction ${transactionId} failed: ${result.error_message}`);
			}
			return {
				transactionId,
				blockId: result.block_id,
				status,
				statusCode: result.status_code,
				events: result.events.map((event) => ({
					type: event.type,
					transactionId: event.transaction_id,
					transactionIndex: Number(event.transaction_index),
					eventIndex: Number(event.event_index),
					data: decodeValue(fromBase64(event.payload)) as IDataObject,
				})),
			};
		}
		await sleep(POLL_INTERVAL_MS);
	}
	throw new Error(
		`The transaction ${transactionId} was sent but not sealed in time. Check its status before sending it again.`,
	);
}
