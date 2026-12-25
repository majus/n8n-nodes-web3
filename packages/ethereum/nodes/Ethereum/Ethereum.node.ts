import type {
	ICredentialsDecrypted,
	ICredentialTestFunctions,
	IDataObject,
	IExecuteFunctions,
	INodeCredentialTestResult,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { CHAIN_OPTIONS } from './chains';
import type { WaitOptions } from './client';
import {
	broadcast,
	connect,
	describeError,
	describeTransaction,
	encodeContractCall,
	parseSignedTransaction,
	signTransaction,
} from './client';
import { Wallet } from './vendor/ethers';

interface TransactionOptions extends Partial<WaitOptions> {
	gasLimit?: number;
	nonce?: number;
}

function getCalldata(node: IExecuteFunctions, i: number): string | undefined {
	switch (node.getNodeParameter('dataSource', i)) {
		case 'contract': {
			const args = node.getNodeParameter('contractArgs', i, {}) as {
				items?: Array<{ value: unknown }>;
			};
			return encodeContractCall(
				node,
				node.getNodeParameter('contractAbi', i),
				node.getNodeParameter('contractMethod', i) as string,
				(args.items ?? []).map(({ value }) => value),
			);
		}
		case 'calldata':
			return node.getNodeParameter('calldata', i) as string;
		default:
			return undefined;
	}
}

async function runOperation(node: IExecuteFunctions, i: number): Promise<IDataObject> {
	const operation = node.getNodeParameter('operation', i) as string;
	const chain = node.getNodeParameter('chain', i) as string;
	const rpcUrl = chain === 'custom' ? (node.getNodeParameter('rpc', i) as string) : '';
	const options = node.getNodeParameter('options', i, {}) as TransactionOptions;
	const waitOptions = {
		confirmations: options.confirmations ?? 1,
		timeoutSeconds: options.timeoutSeconds ?? 60,
	};
	const provider = await connect(node, chain, rpcUrl);
	try {
		if (operation === 'broadcast') {
			const { chainId } = await provider.getNetwork();
			const serialized = node.getNodeParameter('signedTransaction', i) as string;
			const transaction = parseSignedTransaction(node, serialized, chainId);
			return await broadcast(node, provider, transaction, waitOptions);
		}
		const { privateKey } = await node.getCredentials<{ privateKey: string }>('ethereumApi', i);
		const transaction = await signTransaction(provider, privateKey, {
			to: node.getNodeParameter('recipient', i) as string,
			value: String(node.getNodeParameter('value', i, '0')),
			data: getCalldata(node, i),
			gasLimit: options.gasLimit,
			nonce: options.nonce,
		});
		return operation === 'send'
			? await broadcast(node, provider, transaction, waitOptions)
			: describeTransaction(transaction);
	} finally {
		provider.destroy();
	}
}

export class Ethereum implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Ethereum',
		name: 'ethereum',
		icon: { light: 'file:../../icons/ethereum.svg', dark: 'file:../../icons/ethereum.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["chain"] }}',
		description: 'Sign and send transactions on Ethereum and other EVM blockchains',
		defaults: {
			name: 'Ethereum',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'ethereumApi',
				required: true,
				testedBy: 'privateKeyTest',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
					},
				},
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
						name: 'Broadcast',
						value: 'broadcast',
						description: 'Send a transaction that is already signed',
						action: 'Broadcast a signed transaction',
					},
					{
						name: 'Send',
						value: 'send',
						description: 'Sign a transaction and send it',
						action: 'Send a transaction',
					},
					{
						name: 'Sign',
						value: 'sign',
						description: 'Sign a transaction without sending it',
						action: 'Sign a transaction',
					},
				],
				default: 'send',
			},
			{
				displayName: 'Blockchain',
				name: 'chain',
				type: 'options',
				options: CHAIN_OPTIONS,
				required: true,
				default: 'sepolia',
				description:
					'Blockchain to use. The built-in public RPC endpoints are rate limited, so consider a custom one.',
			},
			{
				displayName: 'Custom RPC',
				name: 'rpc',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://rpc.example.org',
				description: 'HTTP URL of a JSON-RPC endpoint. The chain ID is read from it.',
				displayOptions: {
					show: {
						chain: ['custom'],
					},
				},
			},
			{
				displayName: 'Signed Transaction',
				name: 'signedTransaction',
				type: 'string',
				required: true,
				default: '',
				placeholder: '0x02f8…',
				description: 'Serialized transaction returned by the Sign operation',
				displayOptions: {
					show: {
						operation: ['broadcast'],
					},
				},
			},
			{
				displayName: 'Recipient Address',
				name: 'recipient',
				type: 'string',
				required: true,
				default: '',
				description: 'Account or smart contract that receives the transaction',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
					},
				},
			},
			{
				displayName: 'Value',
				name: 'value',
				type: 'string',
				required: true,
				default: '0',
				description: 'Amount to transfer in the native currency, for example 0.01 for 0.01 ETH',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
					},
				},
			},
			{
				displayName: 'Data',
				name: 'dataSource',
				type: 'options',
				options: [
					{ name: 'None', value: 'none' },
					{ name: 'Calldata', value: 'calldata' },
					{ name: 'Contract Method', value: 'contract' },
				],
				required: true,
				default: 'none',
				description: 'What to include in the transaction besides the value',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
					},
				},
			},
			{
				displayName: 'Calldata',
				name: 'calldata',
				type: 'string',
				required: true,
				default: '',
				placeholder: '0x',
				description: 'Encoded call in hexadecimal',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
						dataSource: ['calldata'],
					},
				},
			},
			{
				displayName: 'ABI',
				name: 'contractAbi',
				type: 'json',
				required: true,
				default: '[]',
				description: 'JSON ABI with the definition of the method',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
						dataSource: ['contract'],
					},
				},
			},
			{
				displayName: 'Method Name',
				name: 'contractMethod',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'transfer',
				description:
					'Name of the smart contract method. Use a signature such as transfer(address,uint256) if it is overloaded.',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
						dataSource: ['contract'],
					},
				},
			},
			{
				displayName: 'Method Arguments',
				name: 'contractArgs',
				type: 'fixedCollection',
				default: {},
				placeholder: 'Add Argument',
				typeOptions: {
					multipleValues: true,
				},
				options: [
					{
						name: 'items',
						displayName: 'Argument',
						values: [
							{
								displayName: 'Value',
								name: 'value',
								type: 'string',
								default: '',
								description: 'Argument value. Use JSON for arrays and tuples.',
							},
						],
					},
				],
				description: 'Arguments in the same number and order as in the ABI',
				displayOptions: {
					show: {
						operation: ['send', 'sign'],
						dataSource: ['contract'],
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
						displayName: 'Confirmations',
						name: 'confirmations',
						type: 'number',
						typeOptions: {
							minValue: 0,
						},
						default: 1,
						description: 'Number of confirmations to wait for. Use 0 to return without waiting.',
						displayOptions: {
							show: {
								'/operation': ['broadcast', 'send'],
							},
						},
					},
					{
						displayName: 'Gas Limit',
						name: 'gasLimit',
						type: 'number',
						typeOptions: {
							minValue: 21000,
						},
						default: 21000,
						description: 'Gas limit of the transaction. Estimated if not set.',
						displayOptions: {
							show: {
								'/operation': ['send', 'sign'],
							},
						},
					},
					{
						displayName: 'Nonce',
						name: 'nonce',
						type: 'number',
						typeOptions: {
							minValue: 0,
						},
						default: 0,
						description: 'Transaction nonce. The next one of the account is used if not set.',
						displayOptions: {
							show: {
								'/operation': ['send', 'sign'],
							},
						},
					},
					{
						displayName: 'Timeout',
						name: 'timeoutSeconds',
						type: 'number',
						typeOptions: {
							minValue: 1,
						},
						default: 60,
						description: 'How many seconds to wait for the confirmations',
						displayOptions: {
							show: {
								'/operation': ['broadcast', 'send'],
							},
						},
					},
				],
			},
		],
	};

	methods = {
		credentialTest: {
			async privateKeyTest(
				this: ICredentialTestFunctions,
				credential: ICredentialsDecrypted,
			): Promise<INodeCredentialTestResult> {
				try {
					const { address } = new Wallet(String(credential.data?.privateKey ?? ''));
					return { status: 'OK', message: `The key belongs to ${address}` };
				} catch {
					return { status: 'Error', message: 'The private key is not valid' };
				}
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		for (let i = 0; i < items.length; i++) {
			try {
				returnData.push({ json: await runOperation(this, i), pairedItem: { item: i } });
			} catch (error) {
				const message = describeError(error);
				if (!this.continueOnFail()) {
					throw new NodeOperationError(this.getNode(), message, {
						description: (error as { description?: string }).description,
						itemIndex: i,
					});
				}
				returnData.push({ json: { error: message }, pairedItem: { item: i } });
			}
		}
		return [returnData];
	}
}
