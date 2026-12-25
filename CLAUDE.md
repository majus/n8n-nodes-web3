# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`@majus/n8n-nodes-web3` is an n8n community node package adding web3 integrations: Ethereum/EVM transactions, Farcaster frames, Squid swaps, Lilypad jobs and Flow scripts.

## Commands

Use npm (a `preinstall` hook rejects other package managers). The Node version is in `.nvmrc`.

```sh
npm ci
npm run build     # tsc, then gulp copies node/credential icons (png/svg) into dist/
npm run dev       # tsc --watch; does not copy icons, so run build once first
npm run lint      # eslint with n8n-nodes-base rules; also checks package.json
npm run lintfix
npm run format    # prettier (tabs, single quotes, 100 columns)
```

There is no test suite. To try nodes manually, import the workflows from `examples/` into an n8n instance with this package installed; the README describes each one.

## Architecture

- n8n loads only what the `n8n.nodes` and `n8n.credentials` arrays in `package.json` list, as compiled `dist/...js` paths. A new node or credential must be added there. `index.js` is intentionally empty.
- A node's `credentials[].name` must match the `name` field of a class in `credentials/`. Existing workflows, including `examples/*.json`, refer to nodes and parameters by their `name`, so renaming one breaks them.
- `Ethereum/commons.ts` and `Flow/commons.ts` each export a `Property` map of reusable parameter definitions, which nodes compose by spreading (`{ ...Property.Recipient, required: true }`). `nodes/commons.ts` is different: it holds the Lilypad job client shared by both Lilypad nodes.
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
