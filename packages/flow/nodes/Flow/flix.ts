import { tryParseJson } from './json';
import type { FlixParameter, FlowNetwork } from './types';

interface FlixV100Data {
	cadence: string;
	dependencies?: Record<string, Record<string, Record<string, { address: string } | undefined>>>;
	arguments?: Record<string, FlixParameter>;
}

interface FlixV110Data {
	cadence: { body: string };
	dependencies?: Array<{
		contracts: Array<{
			contract: string;
			networks: Array<{ network: string; address: string }>;
		}>;
	}>;
	parameters?: FlixParameter[];
}

export interface FlixTemplate {
	f_type: string;
	f_version: string;
	data: unknown;
}

export interface ResolvedTemplate {
	cadence: string;
	parameters: FlixParameter[];
}

/** Accepts a template as an object or as (possibly repeatedly) serialized JSON. */
export function parseTemplate(raw: unknown): FlixTemplate {
	let template = raw;
	for (let depth = 0; depth < 2 && typeof template === 'string'; depth++) {
		template = tryParseJson(template);
		if (template === undefined) throw new Error('The template is not valid JSON');
	}
	if ((template as FlixTemplate | null)?.f_type !== 'InteractionTemplate') {
		throw new Error('The template is not a FLIX interaction template');
	}
	return template as FlixTemplate;
}

function escapeRegExp(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function requireAddress(address: string | undefined, contract: string, network: FlowNetwork) {
	if (!address) {
		throw new Error(`The template has no ${network} address for the contract "${contract}"`);
	}
	return address;
}

/** Fills in the contract addresses for the network and lists the arguments in order. */
export function resolveTemplate(template: FlixTemplate, network: FlowNetwork): ResolvedTemplate {
	let cadence: string;
	let parameters: FlixParameter[];
	if (template.f_version === '1.1.0') {
		const data = template.data as FlixV110Data;
		cadence = data.cadence.body;
		for (const { contracts } of data.dependencies ?? []) {
			for (const { contract, networks } of contracts) {
				const match = networks.find((candidate) => candidate.network === network);
				const address = requireAddress(match?.address, contract, network);
				cadence = cadence.replace(
					new RegExp(`import "${escapeRegExp(contract)}"`, 'g'),
					() => `import ${contract} from ${address}`,
				);
			}
		}
		parameters = data.parameters ?? [];
	} else if (template.f_version === '1.0.0') {
		const data = template.data as FlixV100Data;
		cadence = data.cadence;
		for (const [placeholder, contracts] of Object.entries(data.dependencies ?? {})) {
			const [contract, networks] = Object.entries(contracts)[0] ?? [placeholder, {}];
			const address = requireAddress(networks[network]?.address, contract, network);
			cadence = cadence.replace(
				new RegExp(`\\b${escapeRegExp(placeholder)}\\b`, 'g'),
				() => address,
			);
		}
		parameters = Object.values(data.arguments ?? {});
	} else {
		throw new Error(`FLIX version ${template.f_version} is not supported`);
	}
	return { cadence, parameters: [...parameters].sort((a, b) => a.index - b.index) };
}
