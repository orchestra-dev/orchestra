# Orchestra's workflow core and plugins

A workflow names a capability. Activating a project release pins a compatible provider revision. Local and remote plugins use the same Orchestra contract.

![A release binds agent.run@1 to a runner. The shell invokes it through the Orchestra contract and sends its outcome to the pure core. Plugins read evidence and append session entries through that contract. Infrastructure adapters own PostgreSQL access.](diagrams/software-factory/workflow-plugins.svg)

## A release review

![The search plugin queries Orchestra under the actor's grant and returns a citation for A. Orchestra gives it to the project agent. The reviewer supplies B's check, the session resumes, and the agent returns a cited finding. Orchestra validates the reviewer's decision and commits it with its citations and wakeup.](diagrams/software-factory/plugin-release-review.svg)

Providers register their revision, supported contracts, configuration schema and dependencies at startup. If a required binding is missing, the previous release stays active. A paused run keeps its pinned providers. A retry reuses the original operation key.

[Release bindings](software-factory-model-reference.md#definition-format) · [Actor grants](software-factory-application-model.md#people-and-agents-as-actors) · [Recovery](software-factory-model-reference.md#runtime-contract) · [Technology choices and trials](software-factory-stack.md)
