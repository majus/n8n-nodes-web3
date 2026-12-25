import type { Icon, ICredentialType, INodeProperties } from 'n8n-workflow';

export class EthereumApi implements ICredentialType {
	name = 'ethereumApi';

	displayName = 'Ethereum API';

	icon: Icon = { light: 'file:../icons/ethereum.svg', dark: 'file:../icons/ethereum.dark.svg' };

	documentationUrl =
		'https://github.com/majus/n8n-nodes-web3/blob/main/packages/ethereum/README.md#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Private Key',
			name: 'privateKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			required: true,
			default: '',
			description: 'Private key of the account that signs transactions, in hexadecimal',
		},
	];
}
