# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

npm workspace of n8n community node packages, one per service: `packages/{ethereum,flow,squid}`, published as `@majus/n8n-nodes-<name>`. They replace the combined `@majus/n8n-nodes-web3` package. Each follows the official template (https://github.com/n8n-io/n8n-nodes-starter) and uses the `n8n-node` CLI.

## Commands

Use npm (a `preinstall` hook rejects other package managers). The Node version is in `.nvmrc`. Run from the root; add `-w packages/flow` to build or lint one package.

```sh
npm ci
npm run build
npm run lint
npm run lint:fix
npm run format
npm test                              # tests dist, so build first
node --test test/flow.test.js         # one test file
npm run dev -w packages/flow          # n8n in Docker with the node, hot reload
```

## Rules from n8n

- One regular node per package. Add features as operations, not as new nodes.
- No `dependencies` in the packages; only `n8n-workflow` as a peer. Use Node's `crypto` and `this.helpers.httpRequest` instead of SDKs.
- `flow` and `squid` are in strict mode: `eslint.config.mjs` must stay identical to the template. Lint must pass without warnings.
- Inside `catch` blocks only `NodeOperationError` and `NodeApiError` may be thrown. n8n replaces error messages that contain codes such as `ECONNREFUSED`, so put low-level details in `description` and keep transaction hashes in the message.
- Existing workflows refer to nodes as `<package name>.<node name>` and to parameters and credentials by `name`; renaming any of these breaks them. Change behaviour through a new node `version`.

## Architecture

Each `*.node.ts` holds the description and the item loop; the logic is in the files next to it. Tests in `test/` run the compiled nodes with a stand-in for the n8n context (`test/helpers.js`).

### Ethereum

- ethers is a root dev dependency. `scripts/bundle-ethers.mjs` bundles the exports listed in `nodes/Ethereum/vendor/ethers.d.ts` into `dist`; to use another export, add it there. Because of this the package is not eligible for n8n Cloud and not in strict mode.
- `connect()` pins the chain ID, since an ethers provider that has to detect the network retries forever when the endpoint is down.
- Use `describeError()` for ethers errors: their full messages can contain RPC URLs with API keys.

### Flow

- Talks to the Flow REST API directly. `transaction.ts` encodes and signs transactions; a test compares the encoding with a hash produced by `@onflow/sdk`.
- One account is proposer, payer and only authorizer. The signing and hashing algorithms come from the account key on chain.
- Argument types come from the FLIX template, so users provide only ordered values.

### Squid

- Route amounts are scaled by the token's decimals from `/sdk-info`, which is fetched once per execution.

## Releasing

Tags such as `flow@0.2.0` trigger `.github/workflows/publish.yml`, which publishes that package with provenance. Direct `npm publish` is blocked by `prepublishOnly`. `npm run release` regenerates `CHANGELOG.md` from the commits that touch the package, so do not edit it by hand.
