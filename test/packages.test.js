// Packaging checks for the built packages. Run `npm run build` first.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { isBuiltin } = require('node:module');

const root = path.resolve(__dirname, '..', 'packages');

function load(file) {
	const className = path.basename(file).split('.')[0];
	const exported = require(file);
	assert.ok(exported[className], `${file} must export ${className}`);
	return new exported[className]();
}

function listFiles(dir, suffix) {
	return fs
		.readdirSync(dir, { recursive: true })
		.filter((file) => file.endsWith(suffix))
		.map((file) => path.join(dir, file));
}

for (const id of fs.readdirSync(root)) {
	const dir = path.join(root, id);
	const pkg = require(path.join(dir, 'package.json'));

	test(pkg.name, async (t) => {
		assert.strictEqual(pkg.name, `@majus/n8n-nodes-${id}`);
		const credentials = pkg.n8n.credentials.map((file) => load(path.join(dir, file)).name);

		for (const file of pkg.n8n.nodes) {
			await t.test(file, () => {
				const { description } = load(path.join(dir, file));
				const icon = description.icon.replace(/^file:/, '');
				assert.ok(fs.existsSync(path.join(dir, path.dirname(file), icon)), `missing icon ${icon}`);
				for (const { name } of description.credentials ?? []) {
					assert.ok(credentials.includes(name), `credential ${name} is not in this package`);
				}
			});
		}

		await t.test('lists every built node and credential', () => {
			const built = [
				...listFiles(path.join(dir, 'dist'), '.node.js'),
				...listFiles(path.join(dir, 'dist'), '.credentials.js'),
			].map((file) => path.relative(dir, file).split(path.sep).join('/'));
			assert.deepStrictEqual(built.sort(), [...pkg.n8n.nodes, ...pkg.n8n.credentials].sort());
		});

		await t.test('declares every module it requires', () => {
			const declared = { ...pkg.dependencies, ...pkg.peerDependencies };
			for (const file of listFiles(path.join(dir, 'dist'), '.js')) {
				for (const [, request] of fs.readFileSync(file, 'utf8').matchAll(/require\("([^"]+)"\)/g)) {
					if (request.startsWith('.') || isBuiltin(request)) continue;
					const name = request.split('/', request.startsWith('@') ? 2 : 1).join('/');
					assert.ok(declared[name], `${path.relative(dir, file)} requires undeclared ${name}`);
				}
			}
		});
	});
}

test('examples use nodes that exist in the packages', () => {
	const known = new Set();
	for (const id of fs.readdirSync(root)) {
		const dir = path.join(root, id);
		const pkg = require(path.join(dir, 'package.json'));
		for (const file of pkg.n8n.nodes) {
			known.add(`${pkg.name}.${load(path.join(dir, file)).description.name}`);
		}
	}
	for (const file of listFiles(path.resolve(root, '..', 'examples'), '.json')) {
		for (const { type } of JSON.parse(fs.readFileSync(file, 'utf8')).nodes) {
			if (type.startsWith('@majus/')) assert.ok(known.has(type), `${file}: unknown node ${type}`);
		}
	}
});
