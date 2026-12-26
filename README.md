# n8n-nodes-web3

**n8n × web3** is a collection of custom nodes built for n8n, the popular open-source no-code workflow automation tool.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

## Installation

Each integration is a separate community package, so install only what you need:

| Package | Operations |
| --- | --- |
| [`@majus/n8n-nodes-ethereum`](./packages/ethereum) | Send, sign and broadcast EVM transactions |
| [`@majus/n8n-nodes-flow`](./packages/flow) | Run scripts and send transactions on Flow |
| [`@majus/n8n-nodes-squid`](./packages/squid) | Build and track cross-chain swaps with Squid Router |

Each package README covers its operations, credentials and an example workflow. To install a package, follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

### Migrating from `@majus/n8n-nodes-web3`

The combined package is superseded by the packages above. Credentials keep working, but the nodes in existing workflows have to be replaced. See the instructions for [Ethereum](./packages/ethereum/README.md#migrating-from-majusn8n-nodes-web3), [Flow](./packages/flow/README.md#migrating-from-majusn8n-nodes-web3) and [Squid](./packages/squid/README.md#migrating-from-majusn8n-nodes-web3).

Two integrations have no replacement:

- **Lilypad:** its job API is no longer available.
- **Farcaster:** it replaced Frames v1 with Mini Apps.

## Motivation

While n8n is fantastic for automating tasks without needing to code, it doesn’t currently support blockchain integrations.

![n8n-web3-2025-01-21-1421](./assets/n8n-now.png)

That’s where we come in! Our project adds seamless web3 functionalities, making it easy for anyone to interact with various blockchain protocols right within n8n.

![n8n-web3-2025-01-21-1421](./assets/n8n-web3.png)

With **n8n × web3**, no-code developers can effortlessly add blockchain features to their workflows. Plus, pro web3 developers can quickly prototype their decentralized apps and blockchain solutions without the hassle.

## Examples

Each package README shows how to run its example workflow:

- [Ethereum transaction](./packages/ethereum/README.md#example): transfer ETH between accounts
- [Flow balances](./packages/flow/README.md#example): fetch all token balances of an account with a FLIX template
- [Squid route](./packages/squid/README.md#example): get a cross-chain swap route

## Roadmap

We plan for our future custom nodes handle common blockchain tasks like:

- Converting data between JavaScript and Solidity
- Signing data with ECDSA
- Sending raw transactions via JSON RPC
- Automatically generating transaction data from Smart Contract ABIs
- Using standard Smart Contract ABIs without any coding
- Listening for blockchain events to trigger workflows

Down the road, we’d love to expand even more—think support for non-EVM blockchains like Bitcoin and Solana, or adding tools for working directly with Solidity and managing ZK proofs.

Eventually, we aim to have our nodes integrated into n8n’s core, joining the existing ~200 web2 service nodes and making blockchain automation a breeze for everyone.

## Development

This repository is an npm workspace based on the official [n8n node template](https://github.com/n8n-io/n8n-nodes-starter); each package lives in `packages/`. Run from the root:

```sh
npm ci
npm run build
npm run lint
npm test                        # checks the built packages, so build first
npm run dev -w packages/flow    # n8n with the node on http://localhost:5678, needs Docker or Podman
```

### Releasing

GitHub Actions publishes a package to npm, with provenance, when a tag such as `flow@0.2.1` is pushed. On an up-to-date `main`, run:

```sh
cd packages/flow
npm run release   # bumps the version, updates the changelog, commits, tags and pushes
```

For the first release of a package, push the tag for its current version instead: `git tag flow@0.2.0 && git push origin flow@0.2.0`. npm authentication is described in [publish.yml](.github/workflows/publish.yml).

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)

## Licence

[MIT](./LICENSE.md)
