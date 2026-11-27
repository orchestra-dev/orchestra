# Workflows bind capabilities to plugin providers

Workflows declare the capabilities their steps require. Projects bind those contracts to providers supplied by plugins and pin the bindings in each release. This lets a team add an integration or change an agent harness while preserving the meaning of an existing workflow and its history.

The core owns workflow progression, authority and the evidence required to explain a decision. A plugin supplies outcomes through that contract. Storage, queue and client adapters implement the core's interfaces at deployment time. [Stack sketch and release-review example](../workflow-plugins.md)
