// Bundles the parts of ethers used by the Ethereum node into its dist folder. Community node
// packages must not declare runtime dependencies. Run from packages/ethereum.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';

const outDir = path.resolve('dist/nodes/Ethereum/vendor');
const declarations = readFileSync('nodes/Ethereum/vendor/ethers.d.ts', 'utf8');

const { metafile } = await build({
	stdin: { contents: declarations, resolveDir: process.cwd(), loader: 'js' },
	outfile: path.join(outDir, 'ethers.js'),
	bundle: true,
	platform: 'node',
	format: 'cjs',
	target: 'node20',
	treeShaking: true,
	metafile: true,
	// Optional native add-ons of ws, which it loads in a try/catch.
	external: ['bufferutil', 'utf-8-validate'],
});

// Keep the licence of every bundled package.
const packageDirs = new Set(
	Object.keys(metafile.inputs)
		.map((file) => file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1])
		.filter(Boolean),
);
const require = createRequire(import.meta.url);
const licences = [...packageDirs].sort().map((dir) => {
	const { name, version } = require(path.resolve(dir, 'package.json'));
	const file = readdirSync(dir).find((entry) => /^licen[sc]e/i.test(entry));
	if (!file) throw new Error(`No licence file in ${dir}`);
	return `${name}@${version}\n\n${readFileSync(path.join(dir, file), 'utf8').trim()}\n`;
});
writeFileSync(path.join(outDir, 'LICENSES.txt'), licences.join('\n---\n\n'));
