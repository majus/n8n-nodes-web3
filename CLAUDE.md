# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

npm workspace of n8n community node packages adding web3 integrations, one per service: `packages/{ethereum,farcaster,flow,lilypad,squid}`, published as `@majus/n8n-nodes-<name>`. They replace the combined `@majus/n8n-nodes-web3` package; the root `package.json` is private.

## Commands

Use npm (a `preinstall` hook rejects other package managers). The Node version is in `.nvmrc`. Run from the root:

```sh
npm ci
npm run build     # per package: tsc, then gulp copies node/credential icons (png/svg) into dist/
npm run build -w packages/flow
npm run dev -w packages/flow   # tsc --watch; does not copy icons, so run build once first
npm run lint      # eslint with n8n-nodes-base rules; also checks each package.json
npm run lintfix
npm test          # needs a prior build
npm run format    # prettier (tabs, single quotes, 100 columns)
npm run release -- -w packages/flow   # build, lint, test, then npm publish with the given args
```

`test/packages.test.js` only checks packaging: declared nodes and credentials load from `dist`, icons exist, and every required module is a declared dependency. Node behaviour is untested; to try nodes manually, import the workflows from `examples/` into an n8n instance with the packages installed.

## Architecture

- n8n loads only what the `n8n.nodes` and `n8n.credentials` arrays in each package's `package.json` list, as compiled `dist/...js` paths. A new node or credential must be added there.
- Dependencies are hoisted to the root `node_modules`, so a package can import something it does not declare and still work locally; `npm test` catches this.
- Shared config is `tsconfig.base.json` (uses `${configDir}`, so TypeScript >= 5.5), `gulpfile.js` and `.eslintrc.js`.
- A node's `credentials[].name` must match the `name` field of a class in `credentials/`. Existing workflows, including `examples/*.json`, refer to nodes as `<package name>.<node name>` and to parameters by `name`, so renaming any of these breaks them.
- `Ethereum/commons.ts` and `Flow/commons.ts` each export a `Property` map of reusable parameter definitions, which nodes compose by spreading (`{ ...Property.Recipient, required: true }`). `packages/lilypad/nodes/commons.ts` is different: it holds the Lilypad job client shared by both Lilypad nodes.
- Most node files start with `// @ts-nocheck`, so a passing `tsc` says little about them. ESLint ignores all `.js` files, including `Flow/utils.js` and `Flow/signer.js`.

### Ethereum

- The "Custom" blockchain option has an empty string value; that both reveals the `rpc` parameter and makes `chain || rpc` fall through to the custom URL passed to `ethers.getDefaultProvider`.
- `EthereumTxBuilder` signs a transaction without sending it. `EthereumTxExecutor` does not broadcast that signature: it reads the `signature` parameter but signs and sends again from the individual fields with its own credentials.

### Flow

- `Flow/utils.js` wraps `@onflow/fcl`. The network is hardcoded to testnet through a global `fcl.config` call at import time.
- Scripts are supplied as FLIX templates. Argument types come from the template's `data.parameters`, so users provide only ordered values, either as a list or through a field of the input item.
- `Flow/signer.js` signs with P-256 and SHA3-256, so account keys must use those algorithms.

### Lilypad

Both nodes POST to an external HTTP wrapper around the Lilypad CLI (`queueLilypadJob`), sending the wallet private key in the request body over plain HTTP. Inputs are serialized into CLI flags, so escaping in `serializeInputs` matters. The timeout is 20 minutes.

### Squid

One node switches on an `operation` parameter. `execute` and `status` appear in the UI but are unimplemented and return nothing. Route amounts are always scaled by 10^18, whatever the token's decimals.
