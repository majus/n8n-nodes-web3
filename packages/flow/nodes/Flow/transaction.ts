import { createECDH, createPrivateKey, sign } from 'crypto';
import { sansPrefix } from './cadence';
import type { CadenceValue } from './types';

const DOMAIN_TAG = Buffer.alloc(32);
DOMAIN_TAG.write('FLOW-V0.0-transaction');

const CURVES = {
	ECDSA_P256: { ecdh: 'prime256v1', jwk: 'P-256' },
	ECDSA_secp256k1: { ecdh: 'secp256k1', jwk: 'secp256k1' },
} as const;

const HASHES = {
	SHA3_256: 'sha3-256',
	SHA2_256: 'sha256',
} as const;

export type SigningAlgorithm = keyof typeof CURVES;
export type HashingAlgorithm = keyof typeof HASHES;

/** A transaction proposed, paid for and authorized by the same account key. */
export interface FlowTransaction {
	cadence: string;
	args: CadenceValue[];
	referenceBlockId: string;
	gasLimit: number;
	address: string;
	keyId: number;
	sequenceNumber: number;
}

type RlpInput = Buffer | number | RlpInput[];

function encodeNumber(value: number): Buffer {
	const hex = value.toString(16);
	return value === 0
		? Buffer.alloc(0)
		: Buffer.from(hex.padStart(hex.length + (hex.length % 2), '0'), 'hex');
}

function rlpEncode(input: RlpInput): Buffer {
	const isList = Array.isArray(input);
	const payload = isList
		? Buffer.concat(input.map(rlpEncode))
		: typeof input === 'number'
			? encodeNumber(input)
			: input;
	if (!isList && payload.length === 1 && payload[0] < 0x80) return payload;
	const offset = isList ? 0xc0 : 0x80;
	if (payload.length < 56) return Buffer.concat([Buffer.from([offset + payload.length]), payload]);
	const length = encodeNumber(payload.length);
	return Buffer.concat([Buffer.from([offset + 55 + length.length]), length, payload]);
}

function addressToBuffer(address: string) {
	return Buffer.from(sansPrefix(address).padStart(16, '0'), 'hex');
}

/** Builds the message that the payer signs. */
export function encodeEnvelope(transaction: FlowTransaction): Buffer {
	const address = addressToBuffer(transaction.address);
	const payload: RlpInput = [
		Buffer.from(transaction.cadence, 'utf8'),
		transaction.args.map((arg) => Buffer.from(JSON.stringify(arg), 'utf8')),
		Buffer.from(transaction.referenceBlockId, 'hex'),
		transaction.gasLimit,
		address, // Proposer
		transaction.keyId,
		transaction.sequenceNumber,
		address, // Payer
		[address], // Authorizers
	];
	const payloadSignatures: RlpInput = [];
	return Buffer.concat([DOMAIN_TAG, rlpEncode([payload, payloadSignatures])]);
}

function toScalar(privateKey: string) {
	const hex = sansPrefix(privateKey.trim());
	if (!/^[0-9a-f]{1,64}$/i.test(hex)) {
		throw new Error('The private key must be a 32-byte hexadecimal string');
	}
	return Buffer.from(hex.padStart(64, '0'), 'hex');
}

/** Returns the public key in the format used by Flow: hexadecimal X and Y without a prefix. */
export function getPublicKey(privateKey: string, algorithm: SigningAlgorithm): string {
	const ecdh = createECDH(CURVES[algorithm].ecdh);
	ecdh.setPrivateKey(toScalar(privateKey));
	return ecdh.getPublicKey('hex').slice(2);
}

export function signMessage(
	message: Buffer,
	privateKey: string,
	signingAlgorithm: SigningAlgorithm,
	hashingAlgorithm: HashingAlgorithm,
): Buffer {
	const publicKey = getPublicKey(privateKey, signingAlgorithm);
	const key = createPrivateKey({
		format: 'jwk',
		key: {
			kty: 'EC',
			crv: CURVES[signingAlgorithm].jwk,
			d: toScalar(privateKey).toString('base64url'),
			x: Buffer.from(publicKey.slice(0, 64), 'hex').toString('base64url'),
			y: Buffer.from(publicKey.slice(64), 'hex').toString('base64url'),
		},
	});
	return sign(HASHES[hashingAlgorithm], message, { key, dsaEncoding: 'ieee-p1363' });
}

export function isSupportedKey(signingAlgorithm: string, hashingAlgorithm: string): boolean {
	return signingAlgorithm in CURVES && hashingAlgorithm in HASHES;
}
