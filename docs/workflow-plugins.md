# Orchestra's workflow core and plugins

A workflow names a capability. Its project release pins the provider. Local and remote plugins use the same Orchestra contract.

![Clients and plugins use the Orchestra contract. The shell passes facts to the pure core, carries out its decisions and accesses PostgreSQL through typed adapters.](diagrams/software-factory/workflow-plugins.svg)

## A release review

![The evidence-search plugin returns citations to the review agent. If the check covers A, the agent asks for B and waits. A person or agent with the review grant decides on B using the cited finding.](diagrams/software-factory/plugin-release-review.svg)

Providers register their revision, supported contracts, configuration schema and dependencies at startup. If a required binding is missing, the previous release stays active. A paused run keeps its pinned providers. A retry reuses the original operation key.

[Release bindings](software-factory-model-reference.md#definition-format) · [Actor grants](software-factory-application-model.md#people-and-agents-as-actors) · [Recovery](software-factory-model-reference.md#runtime-contract) · [Technology choices and trials](software-factory-stack.md)
