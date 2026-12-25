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

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

### Migrating from `@majus/n8n-nodes-web3`

The combined package is superseded by the packages above. Credentials keep working, but the nodes in existing workflows have to be replaced:

| Old node | Replacement |
| --- | --- |
| Ethereum: Transaction builder | Ethereum node, Sign operation |
| Ethereum: Transaction executor | Ethereum node, Broadcast operation (or Send, to sign and send in one step) |
| Flow Query, Flow Mutate | Flow node, Query and Mutate operations. A transaction that fails on chain now fails the node. |
| Squid Router | Squid Router node from the new package. Check the amounts: they now use the decimals of the token. |
| Lilypad Generic Job, Lilypad Llama3 Job | None. The Lilypad job API is no longer available. |
| Farcaster: Frame builder, Transaction builder | None. Farcaster replaced Frames v1 with Mini Apps. |

## Motivation

While n8n is fantastic for automating tasks without needing to code, it doesn’t currently support blockchain integrations.

![n8n-web3-2025-01-21-1421](./assets/n8n-now.png)

That’s where we come in! Our project adds seamless web3 functionalities, making it easy for anyone to interact with various blockchain protocols right within n8n.

![n8n-web3-2025-01-21-1421](./assets/n8n-web3.png)

There are many clear evidences that web3 integration is demanded by no-code developers community:

- [Need a node to read onchain data](https://community.n8n.io/t/need-a-node-to-read-onchain-data-blockchain-web3/30893)
- [Looking for a freelance for web3 script](https://community.n8n.io/t/looking-for-a-freelance-for-web3-script/54251)
- [How to automate Stripe to Web3 smart contracts?](https://community.n8n.io/t/how-to-automate-stripe-to-web3-smart-contracts/19805)
- [External crypto packages not working, others do](https://community.n8n.io/t/external-crypto-packages-not-working-others-do/34850)
- [Connecting with Farcaster (social media protocol)](https://community.n8n.io/t/connecting-with-farcaster-social-media-protocol/68412)
- [Looking for a Blockchain-Based Data Node—Or Should I Build One?](https://community.n8n.io/t/looking-for-a-blockchain-based-data-node-or-should-i-build-one/79008)
- [N8n Blockchain/Web3 connectors needed?](https://community.n8n.io/t/n8n-blockchain-web3-connectors-needed/26899)
- [I Created a Solana Node for n8n](https://community.n8n.io/t/i-created-a-solana-node-for-n8n/91289)
- [Add ECDSA algorithm to Crypto Node](https://community.n8n.io/t/add-ecdsa-algorithm-to-crypto-node/12228)
- [Node for Interfacing with JsonRPC](https://community.n8n.io/t/node-for-interfacing-with-jsonrpc/5284)

## Operations

With **n8n × web3**, no-code developers can effortlessly add blockchain features to their workflows. Plus, pro web3 developers can quickly prototype their decentralized apps and blockchain solutions without the hassle.

Each package README describes its operations and credentials.

<!-- ## Credentials

_If users need to authenticate with the app/service, provide details here. You should include prerequisites (such as signing up with the service), available authentication methods, and how to set them up._ -->

<!-- ## Compatibility

_State the minimum n8n version, as well as which versions you test against. You can also include any known version incompatibility issues._ -->

<!-- ## Usage

_This is an optional section. Use it to help users with any difficult or confusing aspects of the node._

_By the time users are looking for community nodes, they probably already know n8n basics. But if you expect new users, you can link to the [Try it out](https://docs.n8n.io/try-it-out/) documentation to help them get started._ -->

## Examples

### Ethereum transaction

Allow to transfer an arbitrary amount of ETH from one account to another on EVM blockchain.

![Screenshot from 2025-04-03 21-59-32](https://github.com/user-attachments/assets/d7dab2bb-df5c-4100-a1de-2e6833b9a559)

Custom nodes used: Ethereum.

How to use:

1. Create a new empty workflow.
1. Import `examples/ethereum-tx.json` into the workflow.
1. Double-click on the first Ethereum node and choose Ethereum API access credentials.
1. Execute the workflow manually.
1. Double-click on the rightmost node and check the transaction receipt data.

[Screencast from 2025-04-03 21-58-55.webm](https://github.com/user-attachments/assets/3490764c-99f2-4142-84d3-223177c05e01)

### Squid route

Fetch tokens supported by Squid, find out USDT address on BNB chain and USDC address on Arbitrum and get a swap route for these.

![Screenshot from 2025-04-02 15-10-11](https://github.com/user-attachments/assets/5e66189f-f28b-4ac1-bb14-63a545c50da1)

Custom nodes used: Squid Router.

How to use:

1. Create a new empty workflow.
1. Import `examples/squid-route.json`.
1. Double-click on each of the Squid nodes and choose Squid API access credentials (obtain one [here](https://squidrouter.typeform.com/integrator-id)).
1. Execute the workflow manually.
1. Double-click on the rightmost node and check the route data.

[Screencast from 2025-04-02 15-08-04.webm](https://github.com/user-attachments/assets/c5f70fd8-20c4-4ada-a840-d6316be31123)

### Flow balances (FLIX)

Fetch all token balances for a Flow account using FLIX template.

![Screenshot from 2025-04-02 15-46-07](https://github.com/user-attachments/assets/62729a4f-ec3b-47cb-9acf-f56371e3f601)

Custom nodes used: Flow.

How to use:

1. Create a new empty workflow.
1. Import `examples/flow-flix-balances.json`.
1. Execute the workflow manually.
1. Double-click on the rightmost node and check the account balances.

[Screencast from 2025-04-02 15-45-07.webm](https://github.com/user-attachments/assets/f0909f80-1a19-4063-9747-a1ffe4eec23c)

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
<!-- * _Link to app/service documentation._ -->

<!-- ## Version history

_This is another optional section. If your node has multiple versions, include a short description of available versions and what changed, as well as any compatibility impact._ -->

## Licence

[MIT](./LICENSE.md)
