# @majus/n8n-nodes-ethereum

n8n node for signing and sending transactions on Ethereum and other EVM blockchains. Part of the [n8n × web3](https://github.com/majus/n8n-nodes-web3) collection.

## Installation

Install `@majus/n8n-nodes-ethereum` following the [n8n community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Operations

- **Send** signs a transaction, sends it and waits for confirmations.
- **Sign** returns the signed transaction without sending it.
- **Broadcast** sends a transaction that is already signed. It needs no credentials.

A transaction can carry a value, raw calldata, or a smart contract method call encoded from an ABI. Nonce, gas limit and fees are filled in from the network unless you set the nonce or gas limit yourself.

The built-in blockchains use public RPC endpoints, which are rate limited. For heavy use, choose the **Custom** blockchain and enter the HTTP URL of your own endpoint.

## Credentials

**Ethereum API** holds the private key of the account in hexadecimal. The connection test runs locally and shows the address of the key. Use a dedicated account with a limited balance.

If you connect this node to an AI agent as a tool, the agent can spend the funds of that account.

## Compatibility

[ethers](https://docs.ethers.org/v6/) is bundled into the package. n8n does not allow that on n8n Cloud, so this package is for self-hosted n8n.

## Example

Import [`ethereum-tx.json`](https://github.com/majus/n8n-nodes-web3/blob/main/examples/ethereum-tx.json) into an n8n workflow. It signs a transfer on Sepolia, then broadcasts it. Choose your credential in the first Ethereum node.

## Licence

[MIT](./LICENSE.md)
