import type { INodePropertyOptions } from 'n8n-workflow';

/** Public RPC endpoints. They are rate limited, so heavy use needs a custom endpoint. */
export const CHAINS: Record<string, { name: string; chainId: number; rpcUrl: string }> = {
	arbitrum: {
		name: 'Arbitrum Mainnet',
		chainId: 42161,
		rpcUrl: 'https://arb1.arbitrum.io/rpc',
	},
	base: {
		name: 'Base Mainnet',
		chainId: 8453,
		rpcUrl: 'https://mainnet.base.org',
	},
	bnb: {
		name: 'BNB Chain Mainnet',
		chainId: 56,
		rpcUrl: 'https://bsc-dataseed.bnbchain.org',
	},
	mainnet: {
		name: 'Ethereum Mainnet',
		chainId: 1,
		rpcUrl: 'https://ethereum-rpc.publicnode.com',
	},
	linea: {
		name: 'Linea Mainnet',
		chainId: 59144,
		rpcUrl: 'https://rpc.linea.build',
	},
	optimism: {
		name: 'Optimism Mainnet',
		chainId: 10,
		rpcUrl: 'https://mainnet.optimism.io',
	},
	'arbitrum-sepolia': {
		name: 'Testnet: Arbitrum Sepolia',
		chainId: 421614,
		rpcUrl: 'https://sepolia-rollup.arbitrum.io/rpc',
	},
	'base-sepolia': {
		name: 'Testnet: Base Sepolia',
		chainId: 84532,
		rpcUrl: 'https://sepolia.base.org',
	},
	bnbt: {
		name: 'Testnet: BNB Chain Testnet',
		chainId: 97,
		rpcUrl: 'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
	},
	hoodi: {
		name: 'Testnet: Ethereum Hoodi',
		chainId: 560048,
		rpcUrl: 'https://ethereum-hoodi-rpc.publicnode.com',
	},
	sepolia: {
		name: 'Testnet: Ethereum Sepolia',
		chainId: 11155111,
		rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
	},
	'linea-sepolia': {
		name: 'Testnet: Linea Sepolia',
		chainId: 59141,
		rpcUrl: 'https://rpc.sepolia.linea.build',
	},
	'optimism-sepolia': {
		name: 'Testnet: Optimism Sepolia',
		chainId: 11155420,
		rpcUrl: 'https://sepolia.optimism.io',
	},
};

export const CHAIN_OPTIONS: INodePropertyOptions[] = [
	...Object.entries(CHAINS).map(([value, { name }]) => ({ name, value })),
	{ name: 'Custom', value: 'custom' },
];
