import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';
import type { SquidInfo } from './client';
import { findToken, getInfo, getRoute, getStatus, toBaseUnits } from './client';

// Squid answers with "429 Too Many Requests" if a route is requested right after the token list.
const RATE_LIMIT_DELAY_MS = 1000;

async function buildRoute(node: IExecuteFunctions, i: number, { tokens }: SquidInfo) {
	const fromChain = String(node.getNodeParameter('sourceChain', i));
	const fromToken = node.getNodeParameter('sourceToken', i) as string;
	const { decimals } = findToken(tokens, fromChain, fromToken);
	return await getRoute(node, {
		fromAddress: node.getNodeParameter('sender', i) as string,
		fromChain,
		fromToken,
		fromAmount: toBaseUnits(node.getNodeParameter('amount', i) as string | number, decimals),
		toChain: String(node.getNodeParameter('targetChain', i)),
		toToken: node.getNodeParameter('targetToken', i) as string,
		toAddress: node.getNodeParameter('recipient', i) as string,
		slippage: node.getNodeParameter('slippage', i) as number,
	});
}

export class SquidRouter implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Squid Router',
		name: 'squidRouter',
		icon: { light: 'file:../../icons/squid.svg', dark: 'file:../../icons/squid.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] }}',
		description: 'Find and track cross-chain token swaps with Squid Router',
		defaults: {
			name: 'Squid Router',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'squidApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Build Swap Route',
						value: 'route',
						description: 'Get a quote and the transaction that performs the swap',
						action: 'Build a swap route',
					},
					{
						name: 'Get Swap Status',
						value: 'status',
						description: 'Get the progress of a swap after its transaction was sent',
						action: 'Get a swap status',
					},
					{
						name: 'List Chains',
						value: 'chains',
						description: 'Get the supported blockchains',
						action: 'List chains',
					},
					{
						name: 'List Tokens',
						value: 'tokens',
						description: 'Get the supported tokens',
						action: 'List tokens',
					},
				],
				default: 'route',
			},
			{
				displayName: 'Sender Address',
				name: 'sender',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: {
						operation: ['route'],
					},
				},
			},
			{
				displayName: 'Recipient Address',
				name: 'recipient',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: {
						operation: ['route'],
					},
				},
			},
			{
				displayName: 'Transaction Hash',
				name: 'transactionId',
				type: 'string',
				required: true,
				default: '',
				description: 'Hash of the swap transaction on the source chain',
				displayOptions: {
					show: {
						operation: ['status'],
					},
				},
			},
			{
				displayName: 'Request ID',
				name: 'requestId',
				type: 'string',
				required: true,
				default: '',
				description: 'The requestId returned by Build Swap Route',
				displayOptions: {
					show: {
						operation: ['status'],
					},
				},
			},
			{
				displayName: 'Source Chain ID',
				name: 'sourceChain',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: {
						operation: ['route', 'status'],
					},
				},
			},
			{
				displayName: 'Target Chain ID',
				name: 'targetChain',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: {
						operation: ['route', 'status'],
					},
				},
			},
			{
				displayName: 'Source Token Address',
				name: 'sourceToken',
				// eslint-disable-next-line n8n-nodes-base/node-param-type-options-password-missing
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: {
						operation: ['route'],
					},
				},
			},
			{
				displayName: 'Target Token Address',
				name: 'targetToken',
				// eslint-disable-next-line n8n-nodes-base/node-param-type-options-password-missing
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: {
						operation: ['route'],
					},
				},
			},
			{
				displayName: 'Amount',
				name: 'amount',
				type: 'string',
				required: true,
				default: '',
				placeholder: '0.1',
				description: 'Amount of the source token to swap, for example 0.1',
				displayOptions: {
					show: {
						operation: ['route'],
					},
				},
			},
			{
				displayName: 'Slippage',
				name: 'slippage',
				type: 'number',
				typeOptions: {
					numberPrecision: 2,
					minValue: 0,
					maxValue: 99.99,
				},
				required: true,
				default: 1,
				description: 'Maximum accepted price change, in percent',
				displayOptions: {
					show: {
						operation: ['route'],
					},
				},
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: true,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: {
					show: {
						operation: ['chains', 'tokens'],
					},
				},
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
				},
				default: 50,
				description: 'Max number of results to return',
				displayOptions: {
					show: {
						operation: ['chains', 'tokens'],
						returnAll: [false],
					},
				},
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Quote ID',
						name: 'quoteId',
						type: 'string',
						default: '',
						description:
							'The route.quoteId returned by Build Swap Route. Always set it if the route has one.',
					},
				],
				displayOptions: {
					show: {
						operation: ['status'],
					},
				},
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		let info: SquidInfo | undefined;
		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				let results: IDataObject[];
				if (operation === 'route') {
					if (!info) {
						info = await getInfo(this);
						await sleep(RATE_LIMIT_DELAY_MS);
					}
					results = [await buildRoute(this, i, info)];
				} else if (operation === 'status') {
					const { quoteId } = this.getNodeParameter('options', i, {}) as { quoteId?: string };
					results = [
						await getStatus(this, {
							transactionId: this.getNodeParameter('transactionId', i) as string,
							requestId: this.getNodeParameter('requestId', i) as string,
							fromChainId: String(this.getNodeParameter('sourceChain', i)),
							toChainId: String(this.getNodeParameter('targetChain', i)),
							...(quoteId && { quoteId }),
						}),
					];
				} else if (operation === 'chains' || operation === 'tokens') {
					info ??= await getInfo(this);
					const returnAll = this.getNodeParameter('returnAll', i, true) as boolean;
					const limit = returnAll ? undefined : (this.getNodeParameter('limit', i, 50) as number);
					results = info[operation].slice(0, limit);
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex: i,
					});
				}
				for (const json of results) {
					returnData.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (!this.continueOnFail()) {
					throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
				}
				returnData.push({
					json: { error: (error as Error).message },
					pairedItem: { item: i },
				});
			}
		}
		return [returnData];
	}
}
