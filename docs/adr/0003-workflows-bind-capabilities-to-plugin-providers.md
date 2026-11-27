# Workflows bind capabilities to plugin providers

Workflows declare the capabilities their steps require. Projects bind those contracts to providers supplied by plugins and pin the bindings in each release. This lets a team add an integration or change an agent harness while preserving the meaning of an existing workflow and its history.

At startup a provider registers its revision, supported contracts, configuration schema and dependencies. A missing binding leaves the previous release active. A paused run keeps its pinned providers, and a retry reuses its operation key.

Application plugins return outcomes and access Orchestra data through its scoped commands and queries. The pure workflow core decides transitions from explicit inputs. A thin shell loads those inputs and carries out the decision through core-owned ports. Storage and execution adapters own Orchestra's database connections. PostgreSQL extensions run behind those adapters and use PostgreSQL's own interface. [Workflow and evidence model](../workflow-plugins.md)
