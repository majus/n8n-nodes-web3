import type { IDataObject, IExecuteFunctions, IHttpRequestOptions, JsonObject } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export interface SquidToken extends IDataObject {
	chainId: string;
	address: string;
	decimals: number;
}

export interface SquidInfo {
	chains: IDataObject[];
	tokens: SquidToken[];
}

interface SquidResponse<T> {
	body: T;
	headers: Record<string, string | undefined>;
}

async function request<T>(
	node: IExecuteFunctions,
	options: Omit<IHttpRequestOptions, 'baseURL'>,
): Promise<SquidResponse<T>> {
	try {
		return (await node.helpers.httpRequestWithAuthentication.call(node, 'squidApi', {
			baseURL: 'https://v2.api.squidrouter.com/v2',
			json: true,
			returnFullResponse: true,
			...options,
		})) as SquidResponse<T>;
	} catch (error) {
		throw new NodeApiError(node.getNode(), error as JsonObject);
	}
}

export async function getInfo(node: IExecuteFunctions): Promise<SquidInfo> {
	const { body } = await request<SquidInfo>(node, { url: '/sdk-info' });
	return body;
}

export async function getRoute(node: IExecuteFunctions, params: IDataObject): Promise<IDataObject> {
	const { body, headers } = await request<IDataObject>(node, {
		method: 'POST',
		url: '/route',
		body: params,
	});
	return { ...body, requestId: headers['x-request-id'] };
}

export async function getStatus(
	node: IExecuteFunctions,
	params: IDataObject,
): Promise<IDataObject> {
	const { body } = await request<IDataObject>(node, { url: '/status', qs: params });
	return body;
}

export function findToken(tokens: SquidToken[], chainId: string, address: string): SquidToken {
	const token = tokens.find(
		(candidate) =>
			String(candidate.chainId) === chainId &&
			candidate.address.toLowerCase() === address.toLowerCase(),
	);
	if (!token) throw new Error(`Squid does not support the token ${address} on chain ${chainId}`);
	return token;
}

/** Converts a decimal amount to the smallest unit of the token without rounding. */
export function toBaseUnits(amount: string | number, decimals: number): string {
	const text =
		typeof amount === 'number'
			? amount.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 })
			: amount.trim();
	const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
	if (!match) throw new Error(`"${text}" is not a valid amount`);
	const fraction = (match[2] ?? '').replace(/0+$/, '');
	if (fraction.length > decimals) {
		throw new Error(`The amount ${text} has more than the ${decimals} decimals of the token`);
	}
	const units = BigInt(match[1] + fraction.padEnd(decimals, '0'));
	if (units === BigInt(0)) throw new Error('The amount must be greater than 0');
	return units.toString();
}
