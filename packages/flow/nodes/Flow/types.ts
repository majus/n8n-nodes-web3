import type { IDataObject } from 'n8n-workflow';

export type FlowNetwork = 'mainnet' | 'testnet';

/** A value in the JSON-Cadence data interchange format. */
export interface CadenceValue {
	type: string;
	value?: unknown;
}

/** An argument declared by a FLIX template. */
export interface FlixParameter {
	index: number;
	type: string;
}

export interface FlowAccount extends IDataObject {
	address: string;
	keyId: number;
	privateKey: string;
}
