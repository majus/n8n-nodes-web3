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
import { encodeArguments, sansPrefix } from './cadence';
import { runScript, sendTransaction, waitForSeal } from './client';
import { parseTemplate, resolveTemplate } from './flix';
import { getPublicKey } from './transaction';
import type { FlowAccount, FlowNetwork } from './types';

interface FlowOptions {
	argsList?: { items?: Array<{ value: unknown }> };
	argsField?: string;
	gasLimit?: number;
}

export class Flow implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Flow',
		name: 'flow',
		icon: { light: 'file:../../icons/flow.svg', dark: 'file:../../icons/flow.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["network"] }}',
		description: 'Run scripts and send transactions on the Flow blockchain',
		defaults: {
			name: 'Flow',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'flowChainApi',
				required: true,
				testedBy: 'flowKeyTest',
				displayOptions: {
					show: {
						operation: ['mutate'],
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
						name: 'Query',
						value: 'query',
						description: 'Run a read-only script',
						action: 'Run a script',
					},
					{
						name: 'Mutate',
						value: 'mutate',
						description: 'Sign and send a transaction, then wait until it is sealed',
						action: 'Send a transaction',
					},
				],
				default: 'query',
			},
			{
				displayName: 'Network',
				name: 'network',
				type: 'options',
				options: [
					{ name: 'Mainnet', value: 'mainnet' },
					{ name: 'Testnet', value: 'testnet' },
				],
				required: true,
				default: 'testnet',
			},
			{
				displayName: 'Template',
				name: 'template',
				type: 'json',
				default: '',
				required: true,
				description:
					'Flow Interaction Template (FLIX) with the Cadence code. Versions 1.0.0 and 1.1.0 are supported.',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Arguments',
						name: 'argsList',
						type: 'fixedCollection',
						default: {},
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
										description: 'Argument value. Use JSON for arrays and dictionaries.',
									},
								],
							},
						],
						description: 'Arguments in the same number and order as in the template',
					},
					{
						displayName: 'Arguments Field',
						name: 'argsField',
						type: 'string',
						default: 'args',
						description:
							'Name of the input field holding an array of arguments. Ignored if Arguments is set.',
					},
					{
						displayName: 'Gas Limit',
						name: 'gasLimit',
						type: 'number',
						typeOptions: {
							minValue: 1,
							maxValue: 9999,
						},
						default: 500,
						description: 'Maximum computation the transaction may use',
						displayOptions: {
							show: {
								'/operation': ['mutate'],
							},
						},
					},
				],
			},
		],
	};

	methods = {
		credentialTest: {
			async flowKeyTest(
				this: ICredentialTestFunctions,
				credential: ICredentialsDecrypted,
			): Promise<INodeCredentialTestResult> {
				const { address, privateKey } = credential.data as FlowAccount;
				if (!/^[0-9a-f]{16}$/i.test(sansPrefix(address ?? ''))) {
					return { status: 'Error', message: 'The account address must be 16 hexadecimal digits' };
				}
				try {
					getPublicKey(privateKey ?? '', 'ECDSA_P256');
				} catch (error) {
					return { status: 'Error', message: (error as Error).message };
				}
				return {
					status: 'OK',
					message: 'The format is valid. The key is checked against the account when it is used.',
				};
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const network = this.getNodeParameter('network', i) as FlowNetwork;
				const options = this.getNodeParameter('options', i, {}) as FlowOptions;
				const template = parseTemplate(this.getNodeParameter('template', i));
				const { cadence, parameters } = resolveTemplate(template, network);
				const values =
					options.argsList?.items?.map(({ value }) => value) ??
					(options.argsField ? items[i].json[options.argsField] : []);
				if (!Array.isArray(values)) {
					throw new NodeOperationError(
						this.getNode(),
						`The input field "${options.argsField}" must hold an array of arguments`,
						{ itemIndex: i },
					);
				}
				const args = encodeArguments(parameters, values);
				let json: IDataObject;
				if (operation === 'query') {
					json = { result: (await runScript(this, network, cadence, args)) as IDataObject };
				} else if (operation === 'mutate') {
					const account = await this.getCredentials<FlowAccount>('flowChainApi', i);
					const gasLimit = options.gasLimit ?? 500;
					const id = await sendTransaction(this, network, account, cadence, args, gasLimit);
					json = await waitForSeal(this, network, id);
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex: i,
					});
				}
				returnData.push({ json, pairedItem: { item: i } });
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
