# @majus/n8n-nodes-flow

n8n node for the [Flow](https://flow.com) blockchain, on Mainnet and Testnet. Part of the [n8n × web3](https://github.com/majus/n8n-nodes-web3) collection.

## Installation

Install `@majus/n8n-nodes-flow` following the [n8n community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Operations

- **Query** runs a read-only script. It needs no credentials.
- **Mutate** signs and sends a transaction, then waits until it is sealed.

Both take the Cadence code as a [Flow Interaction Template](https://developers.flow.com/build/tools/clients/fcl-js/interaction-templates) (FLIX) in version 1.0.0 or 1.1.0. Arguments are converted to the types declared in the template, so enter only the values, in order. Use JSON for arrays and dictionaries, and strings for large numbers.

## Credentials

**Flow Blockchain API** holds the account address, the index of the account key and its private key in hexadecimal. The connection test checks the format only. Before sending a transaction, the node also checks that the key belongs to the account on the selected network.

## Example

Import [`flow-flix-balances.json`](https://github.com/majus/n8n-nodes-web3/blob/main/examples/flow-flix-balances.json) into an n8n workflow. It fetches all token balances of an account on Testnet and needs no credentials.

## Licence

[MIT](./LICENSE.md)
