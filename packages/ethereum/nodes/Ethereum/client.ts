import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { CHAINS } from './chains';
import {
	FetchRequest,
	Interface,
	isHexString,
	JsonRpcProvider,
	Network,
	parseEther,
	Transaction,
	Wallet,
} from './vendor/ethers';

const REQUEST_TIMEOUT_MS = 30_000;

export interface TransactionInput {
	to: string;
	value: string;
	data?: string;
	gasLimit?: number;
	nonce?: number;
}

export interface WaitOptions {
	confirmations: number;
	timeoutSeconds: number;
}

function createRequest(rpcUrl: string) {
	const request = new FetchRequest(rpcUrl);
	request.timeout = REQUEST_TIMEOUT_MS;
	return request;
}

export async function connect(
	node: IExecuteFunctions,
	chain: string,
	customRpcUrl: string,
): Promise<JsonRpcProvider> {
	const known = CHAINS[chain];
	if (known) {
		const network = new Network(chain, known.chainId);
		return new JsonRpcProvider(createRequest(known.rpcUrl), network, { staticNetwork: network });
	}
	if (!/^https?:\/\//.test(customRpcUrl)) {
		throw new Error('The custom RPC endpoint must be an HTTP or HTTPS URL');
	}
	// Ask for the chain ID directly: the provider itself would retry forever if this failed.
	const probe = new JsonRpcProvider(createRequest(customRpcUrl), 1, { staticNetwork: true });
	let network: Network;
	try {
		const [response] = await probe._send({
			id: 1,
			jsonrpc: '2.0',
			method: 'eth_chainId',
			params: [],
		});
		if (!('result' in response)) throw new Error('eth_chainId failed');
		network = new Network('custom', BigInt(response.result));
	} catch (error) {
		throw new NodeOperationError(node.getNode(), 'The custom RPC endpoint is not usable', {
			description: describeError(error),
		});
	} finally {
		probe.destroy();
	}
	return new JsonRpcProvider(createRequest(customRpcUrl), network, { staticNetwork: network });
}

/** Converts text from the UI to the value that the ABI type expects. */
function parseArgument(node: IExecuteFunctions, type: string, value: unknown): unknown {
	if (typeof value !== 'string') return value;
	if (type.endsWith(']') || type.startsWith('tuple')) {
		try {
			return JSON.parse(value);
		} catch {
			throw new NodeOperationError(
				node.getNode(),
				`Arguments of the type ${type} must be valid JSON`,
			);
		}
	}
	if (type === 'bool') {
		const text = value.trim().toLowerCase();
		if (text !== 'true' && text !== 'false') {
			throw new Error(`"${value}" is not a valid bool. Use true or false.`);
		}
		return text === 'true';
	}
	return type === 'string' ? value : value.trim();
}

export function encodeContractCall(
	node: IExecuteFunctions,
	abi: unknown,
	method: string,
	values: unknown[],
): string {
	let fragments = abi;
	if (typeof abi === 'string') {
		try {
			fragments = JSON.parse(abi);
		} catch {
			throw new NodeOperationError(node.getNode(), 'The ABI is not valid JSON');
		}
	}
	if (!Array.isArray(fragments)) throw new Error('The ABI must be an array');
	const contract = new Interface(fragments);
	const fragment = contract.getFunction(method);
	if (!fragment) throw new Error(`The ABI has no method "${method}"`);
	if (values.length !== fragment.inputs.length) {
		throw new Error(
			`${fragment.name} takes ${fragment.inputs.length} arguments, got ${values.length}`,
		);
	}
	return contract.encodeFunctionData(
		fragment,
		fragment.inputs.map((input, index) => parseArgument(node, input.type, values[index])),
	);
}

export async function signTransaction(
	provider: JsonRpcProvider,
	privateKey: string,
	input: TransactionInput,
): Promise<Transaction> {
	if (input.data && !isHexString(input.data)) {
		throw new Error('The calldata must be a hexadecimal string starting with 0x');
	}
	const signer = new Wallet(privateKey, provider);
	const request = await signer.populateTransaction({
		to: input.to,
		value: parseEther(input.value.trim() || '0'),
		data: input.data || undefined,
		gasLimit: input.gasLimit || undefined,
		nonce: input.nonce,
	});
	return Transaction.from(await signer.signTransaction(request));
}

export function parseSignedTransaction(
	node: IExecuteFunctions,
	serialized: string,
	chainId: bigint,
): Transaction {
	let transaction: Transaction;
	try {
		transaction = Transaction.from(serialized.trim());
	} catch {
		throw new NodeOperationError(node.getNode(), 'The signed transaction is not valid');
	}
	if (!transaction.isSigned()) throw new Error('The transaction is not signed');
	if (transaction.chainId !== chainId) {
		throw new Error(
			`The transaction is signed for chain ${transaction.chainId}, not for chain ${chainId}`,
		);
	}
	return transaction;
}

export function describeTransaction(transaction: Transaction): IDataObject {
	return {
		hash: transaction.hash,
		signedTransaction: transaction.serialized,
		chainId: Number(transaction.chainId),
		from: transaction.from,
		to: transaction.to,
		nonce: transaction.nonce,
		value: transaction.value.toString(),
		data: transaction.data,
		gasLimit: transaction.gasLimit.toString(),
	};
}

export async function broadcast(
	node: IExecuteFunctions,
	provider: JsonRpcProvider,
	transaction: Transaction,
	{ confirmations, timeoutSeconds }: WaitOptions,
): Promise<IDataObject> {
	const response = await provider.broadcastTransaction(transaction.serialized);
	if (confirmations === 0) return { hash: response.hash };
	try {
		const receipt = await response.wait(confirmations, timeoutSeconds * 1000);
		return { hash: response.hash, receipt: receipt?.toJSON() };
	} catch (error) {
		if ((error as { code?: string }).code === 'CALL_EXCEPTION') {
			throw new NodeOperationError(node.getNode(), `The transaction ${response.hash} was reverted`);
		}
		// n8n replaces messages that contain network error codes, which would hide the hash.
		throw new NodeOperationError(
			node.getNode(),
			`The transaction ${response.hash} was sent but not confirmed. Check its status before sending it again.`,
			{ description: describeError(error) },
		);
	}
}

/** Full ethers messages include the request, which can expose API keys in RPC URLs. */
export function describeError(error: unknown): string {
	const { shortMessage, message } = error as { shortMessage?: string; message: string };
	return shortMessage ?? message;
}
