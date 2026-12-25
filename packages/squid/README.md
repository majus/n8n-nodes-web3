# @majus/n8n-nodes-squid

n8n node for cross-chain token swaps via [Squid Router](https://www.squidrouter.com/). Part of the [n8n × web3](https://github.com/majus/n8n-nodes-web3) collection.

## Installation

Install `@majus/n8n-nodes-squid` following the [n8n community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Operations

- **Build Swap Route** returns a quote and the transaction that performs the swap.
- **Get Swap Status** tracks a swap after its transaction was sent.
- **List Chains** and **List Tokens** return what Squid supports.

The node does not send transactions. To execute a swap, pass `route.transactionRequest` to a node that can, such as `@majus/n8n-nodes-ethereum`. Swapping an ERC-20 token also requires approving it for the Squid contract first.

The amount is in whole tokens, for example `0.1`. The node looks up the decimals of the token.

## Credentials

**Squid API** holds the integrator ID, which you can [request from Squid](https://squidrouter.typeform.com/integrator-id).

## Example

Import [`squid-route.json`](https://github.com/majus/n8n-nodes-web3/blob/main/examples/squid-route.json) into an n8n workflow. It finds USDT on BNB Chain and USDC on Arbitrum and gets a swap route between them.

## Licence

[MIT](./LICENSE.md)
