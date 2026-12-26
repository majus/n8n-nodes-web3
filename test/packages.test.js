// Packaging checks for the built packages. Run `npm run build` first.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { isBuiltin } = require('node:module');

const { packagesDir: root } = require('./helpers');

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
				const codex = require(path.join(dir, file.replace(/\.js$/, '.json')));
				assert.strictEqual(codex.node, `${pkg.name}.${description.name}`);
				for (const icon of Object.values(description.icon)) {
					const iconPath = path.join(dir, path.dirname(file), icon.replace(/^file:/, ''));
					assert.ok(fs.existsSync(iconPath), `missing icon ${icon}`);
				}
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

		await t.test('needs nothing but n8n-workflow at runtime', () => {
			assert.strictEqual(pkg.dependencies, undefined);
			// Optional add-ons of ws, which is bundled with ethers. It works without them.
			const allowed = ['n8n-workflow', 'bufferutil', 'utf-8-validate'];
			for (const file of listFiles(path.join(dir, 'dist'), '.js')) {
				for (const [, request] of fs.readFileSync(file, 'utf8').matchAll(/require\("([^"]+)"\)/g)) {
					if (request.startsWith('.') || isBuiltin(request)) continue;
					assert.ok(allowed.includes(request), `${path.relative(dir, file)} requires ${request}`);
				}
			}
		});
	});
}

test('examples use nodes, versions and parameters that exist in the packages', () => {
	const known = new Map();
	for (const id of fs.readdirSync(root)) {
		const dir = path.join(root, id);
		const pkg = require(path.join(dir, 'package.json'));
		for (const file of pkg.n8n.nodes) {
			const { description } = load(path.join(dir, file));
			known.set(`${pkg.name}.${description.name}`, description);
		}
	}
	for (const file of listFiles(path.resolve(root, '..', 'examples'), '.json')) {
		for (const node of JSON.parse(fs.readFileSync(file, 'utf8')).nodes) {
			if (!node.type.startsWith('@majus/')) continue;
			const description = known.get(node.type);
			assert.ok(description, `${file}: unknown node ${node.type}`);
			assert.ok([description.version].flat().includes(node.typeVersion), `${file}: ${node.name}`);
			const { operation } = node.parameters;
			for (const [name, value] of Object.entries(node.parameters)) {
				const property = description.properties.find(
					(candidate) =>
						candidate.name === name &&
						(candidate.displayOptions?.show?.operation?.includes(operation) ?? true),
				);
				assert.ok(property, `${file}: ${node.name} has no parameter ${name} for ${operation}`);
				if (property.type === 'options') {
					const values = property.options.map((option) => option.value);
					assert.ok(values.includes(value), `${file}: ${node.name} has invalid ${name} ${value}`);
				}
			}
		}
	}
});
