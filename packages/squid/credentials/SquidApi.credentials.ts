import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class SquidApi implements ICredentialType {
	name = 'squidApi';

	displayName = 'Squid API';

	icon: Icon = { light: 'file:../icons/squid.svg', dark: 'file:../icons/squid.dark.svg' };

	documentationUrl =
		'https://github.com/majus/n8n-nodes-web3/blob/main/packages/squid/README.md#credentials';

	properties: INodeProperties[] = [
		// The integrator ID is the only thing that authenticates requests.
		// eslint-disable-next-line @n8n/community-nodes/credential-unnecessary-password
		{
			displayName: 'Integrator ID',
			name: 'integrator',
			type: 'string',
			typeOptions: {
				password: true,
			},
			required: true,
			default: '',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'x-integrator-id': '={{ $credentials.integrator }}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://v2.api.squidrouter.com/v2',
			url: '/chains',
		},
	};
}
