import type { Icon, ICredentialType, INodeProperties } from 'n8n-workflow';

export class FlowChainApi implements ICredentialType {
	name = 'flowChainApi';

	displayName = 'Flow Blockchain API';

	icon: Icon = { light: 'file:../icons/flow.svg', dark: 'file:../icons/flow.svg' };

	documentationUrl =
		'https://github.com/majus/n8n-nodes-web3/blob/main/packages/flow/README.md#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Account Address',
			name: 'address',
			type: 'string',
			required: true,
			default: '',
			placeholder: '0xae491da231ebeebc',
		},
		{
			displayName: 'Key ID',
			name: 'keyId',
			type: 'number',
			default: 0,
			description: 'Index of the account key',
		},
		{
			displayName: 'Private Key',
			name: 'privateKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			required: true,
			default: '',
			description: 'Private key matching the account key, in hexadecimal',
		},
	];
}
