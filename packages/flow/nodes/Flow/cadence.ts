import { tryParseJson } from './json';
import type { CadenceValue, FlixParameter } from './types';

const INTEGER_TYPE = /^(U?Int(8|16|32|64|128|256)?|Word(8|16|32|64|128|256))$/;

function parseJson(value: unknown, type: string): unknown {
	if (typeof value !== 'string') return value;
	const parsed = tryParseJson(value);
	if (parsed === undefined) throw new Error(`Expected a JSON value for the type ${type}`);
	return parsed;
}

function encodeInteger(type: string, value: unknown): CadenceValue {
	const text = String(value).trim();
	const isValid = type.startsWith('Int') ? /^-?\d+$/.test(text) : /^\d+$/.test(text);
	if (!isValid || (typeof value === 'number' && !Number.isSafeInteger(value))) {
		throw new Error(`"${text}" is not a valid ${type}. Pass large numbers as strings.`);
	}
	return { type, value: text };
}

function encodeFixedPoint(type: string, value: unknown): CadenceValue {
	const text = String(value).trim();
	const match = /^(-?)(\d+)(?:\.(\d{1,8}))?$/.exec(text);
	if (!match || (match[1] && type === 'UFix64')) {
		throw new Error(`"${text}" is not a valid ${type}. Use at most 8 decimal places.`);
	}
	return { type, value: match[3] ? text : `${text}.0` };
}

function encodeBoolean(value: unknown): CadenceValue {
	const text = String(value).trim().toLowerCase();
	if (text !== 'true' && text !== 'false') {
		throw new Error(`"${text}" is not a valid Bool. Use true or false.`);
	}
	return { type: 'Bool', value: text === 'true' };
}

function encodeAddress(value: unknown): CadenceValue {
	const address = withPrefix(String(value).trim());
	if (!/^0x[0-9a-f]{1,16}$/i.test(address)) {
		throw new Error(`"${address}" is not a valid Flow address`);
	}
	return { type: 'Address', value: address };
}

/** Finds the separator at the top nesting level of a composite Cadence type. */
function topLevelIndexOf(type: string, separator: string) {
	let depth = 0;
	for (let i = 0; i < type.length; i++) {
		if ('[{'.includes(type[i])) depth++;
		else if (']}'.includes(type[i])) depth--;
		else if (type[i] === separator && depth === 0) return i;
	}
	return -1;
}

/** Converts a user-provided value to JSON-Cadence according to the Cadence type. */
export function encodeArgument(rawType: string, value: unknown): CadenceValue {
	const type = rawType.trim();
	if (type.endsWith('?')) {
		const isEmpty = value === null || value === undefined || value === '';
		return { type: 'Optional', value: isEmpty ? null : encodeArgument(type.slice(0, -1), value) };
	}
	if (value === null || value === undefined) {
		throw new Error(`A value of the type ${type} is required`);
	}
	if (type.startsWith('[') && type.endsWith(']')) {
		const inner = type.slice(1, -1);
		const separator = topLevelIndexOf(inner, ';');
		const itemType = separator < 0 ? inner : inner.slice(0, separator);
		const items = parseJson(value, type);
		if (!Array.isArray(items)) throw new Error(`Expected an array for the type ${type}`);
		if (separator >= 0 && items.length !== Number(inner.slice(separator + 1))) {
			throw new Error(`Wrong number of items for the type ${type}`);
		}
		return { type: 'Array', value: items.map((item) => encodeArgument(itemType, item)) };
	}
	if (type.startsWith('{') && type.endsWith('}')) {
		const inner = type.slice(1, -1);
		const separator = topLevelIndexOf(inner, ':');
		const entries = parseJson(value, type);
		if (separator < 0 || !entries || typeof entries !== 'object' || Array.isArray(entries)) {
			throw new Error(`Expected an object for the type ${type}`);
		}
		return {
			type: 'Dictionary',
			value: Object.entries(entries).map(([key, item]) => ({
				key: encodeArgument(inner.slice(0, separator), key),
				value: encodeArgument(inner.slice(separator + 1), item),
			})),
		};
	}
	if (INTEGER_TYPE.test(type)) return encodeInteger(type, value);
	if (type === 'UFix64' || type === 'Fix64') return encodeFixedPoint(type, value);
	if (type === 'Bool') return encodeBoolean(value);
	if (type === 'Address') return encodeAddress(value);
	if (type === 'String' || type === 'Character') return { type, value: String(value) };
	throw new Error(`Arguments of the type ${type} are not supported`);
}

export function encodeArguments(parameters: FlixParameter[], values: unknown[]): CadenceValue[] {
	if (values.length > parameters.length) {
		throw new Error(`The template takes ${parameters.length} arguments, got ${values.length}`);
	}
	const args: CadenceValue[] = [];
	const problems: string[] = [];
	parameters.forEach(({ type }, index) => {
		try {
			args.push(encodeArgument(type, values[index]));
		} catch (error) {
			problems.push(`Argument ${index + 1}: ${(error as Error).message}`);
		}
	});
	if (problems.length > 0) throw new Error(problems.join('. '));
	return args;
}

interface CompositeValue {
	fields: Array<{ name: string; value: CadenceValue }>;
}

/** Converts a JSON-Cadence value to plain JSON. Numbers stay strings to keep their precision. */
export function decodeValue({ type, value }: CadenceValue): unknown {
	switch (type) {
		case 'Void':
			return null;
		case 'Optional':
			return value ? decodeValue(value as CadenceValue) : null;
		case 'Array':
			return (value as CadenceValue[]).map(decodeValue);
		case 'Dictionary':
			return Object.fromEntries(
				(value as Array<{ key: CadenceValue; value: CadenceValue }>).map((entry) => {
					const key = decodeValue(entry.key);
					return [
						typeof key === 'object' ? JSON.stringify(key) : String(key),
						decodeValue(entry.value),
					];
				}),
			);
		case 'Struct':
		case 'Resource':
		case 'Event':
		case 'Contract':
		case 'Attachment':
		case 'Enum':
			return Object.fromEntries(
				(value as CompositeValue).fields.map((field) => [field.name, decodeValue(field.value)]),
			);
		case 'InclusiveRange': {
			const range = value as Record<'start' | 'end' | 'step', CadenceValue>;
			return {
				start: decodeValue(range.start),
				end: decodeValue(range.end),
				step: decodeValue(range.step),
			};
		}
		case 'Type':
			return (value as { staticType: unknown }).staticType;
		default:
			return value;
	}
}

export function withPrefix(address: string) {
	return address.startsWith('0x') ? address : `0x${address}`;
}

export function sansPrefix(address: string) {
	return address.replace(/^0x/, '');
}
