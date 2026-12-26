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

[`squid-route.json`](https://github.com/majus/n8n-nodes-web3/blob/main/examples/squid-route.json) finds USDT on BNB Chain and USDC on Arbitrum and gets a swap route between them.

![Squid example workflow](https://github.com/user-attachments/assets/5e66189f-f28b-4ac1-bb14-63a545c50da1)

1. Create an empty workflow and import the file.
1. Open the **Fetch tokens** and **Get Route** nodes and choose your Squid API credential in each.
1. Execute the workflow.
1. Open the **Get Route** node to see the route.

[Watch the screencast](https://github.com/user-attachments/assets/c5f70fd8-20c4-4ada-a840-d6316be31123)

## Migrating from `@majus/n8n-nodes-web3`

Credentials keep working, but the nodes in existing workflows have to be replaced:

| Old node | Replacement |
| --- | --- |
| Squid Router | Squid Router node from this package. Check the amounts: they now use the decimals of the token. |

## Licence

[MIT](./LICENSE.md)
