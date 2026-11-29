# Deploying Orchestra

One definition in the repository deploys one environment. An environment is one isolated deployment of Orchestra, such as the pilot or one customer's. A deployment target is the kind of place an environment runs. The first deployment targets are AKS on Azure, EKS on AWS and K3s on a customer's premises. [Glossary](../GLOSSARY.md)

The definition uses an existing tool wherever one does the job. We write our own code only where no tool does. Helm, Pulumi, Flux, the PostgreSQL operator, the OpenTelemetry Collector and each cloud's identity, registry and secret services do the work below. The management plane creates, upgrades and tears down environments by running this definition, and its design is open. [#39](https://github.com/JimLundin/orchestra/issues/39)

## The chart

A Helm chart holds the API and worker deployments, configuration, network policies, the PostgreSQL resource and the check job. Each deployment target has its own values file. The build generates the chart's `values.schema.json` from the Effect Schema of the deployment configuration, so the shell and the chart check the same type. The chart takes references to existing Secrets and never secret values. [#15](https://github.com/JimLundin/orchestra/issues/15)

## The Pulumi program

A Pulumi program in TypeScript creates what lives outside the cluster. Each cloud sits behind one interface for the cluster, the object store, the registry, the secret store and workload identity. The program implements that interface for Azure and for AWS from the start. It also supports several database writers from the start, so growing past one primary changes values and adds no module. [Scaling past one primary](scaling.md)

Each environment has two Pulumi stacks. The data stack holds the object store bucket, the backups and the key that encrypts Pulumi's secrets. The cluster stack holds the cluster, its network, its identities and Flux. Pulumi keeps its state in the environment's own cloud. On Azure the state is in Azure Blob Storage with a Key Vault key, and on AWS it is in S3 with a KMS key.

## Accounts and the bootstrap

The Pulumi program takes the cloud account and the identity it deploys with as inputs. An account the management plane creates and a customer's own account use the same program. A customer who brings their own account grants us a federated role. How the customer grants and revokes that role is open. [#39](https://github.com/JimLundin/orchestra/issues/39)

Each cloud organisation needs one bootstrap. Someone with billing and role rights runs it once. The bootstrap creates the deploy identity, its trust in GitHub's OIDC issuer and its role. The deploy workflow runs every later step.

## Delivery

A GitHub Actions workflow runs Pulumi. It signs in to the cloud with GitHub's OIDC token and holds no stored cloud credential. Each environment is a protected GitHub environment, so a workflow run against it waits for the owner's approval. The deploy, destroy and restore workflows all run this way.

Flux in each cluster pulls the chart and the environment's values from our registry. Flux opens outbound connections only, and no step calls the cluster's Kubernetes API from outside the environment. Flux installs the chart, which revises [#15](https://github.com/JimLundin/orchestra/issues/15), where Pulumi installed it. On Azure, Pulumi installs Flux through the AKS Flux extension. How Pulumi installs Flux on EKS without calling the Kubernetes API from outside is open. [#40](https://github.com/JimLundin/orchestra/issues/40)

CI pushes images to each cloud's own registry through OIDC. The nodes pull them through their managed identity. The chart pins each image by digest.

## Isolation and the public endpoint

Environments share no data. Each has its own cloud account or premises, cluster, database, object store and secret store.

The only public endpoint is HTTPS ingress for the browser and the API. The Kubernetes API, the database, the object store and the secret store accept no connection from outside the environment. Private endpoints and a private cluster API close them. Which ingress controller and certificate issuer the chart uses is open. [#41](https://github.com/JimLundin/orchestra/issues/41)

## Identity and secrets

Pods reach the object store, the registry and the secret store through the cloud's workload identity. Azure Workload Identity provides it on Azure and EKS Pod Identity on AWS. The chart takes the service account's identity annotation from the values file. No storage key or registry token sits in the cluster.

A provider that can't federate, such as one that calls a model API with a key, gets its secret through the secret-store port when it uses it. Azure Key Vault and AWS Secrets Manager are the secret-store providers on the clouds.

People sign in with OIDC against the identity provider that the environment's values name, Entra ID first. The chart carries the issuer and the client ID and no client secret. Sign-in uses the authorization code flow with PKCE.

A publishing provider authenticates with its own platform's OIDC token. The app accepts only the issuers and subjects registered for that provider. Which actor a token maps to is open. [#17](https://github.com/JimLundin/orchestra/issues/17)

## What leaves an environment

An OpenTelemetry Collector in each environment exports a fixed, versioned list of measures and nothing else. For billing, the list holds usage counts. For maintenance, it holds the running release, health, backup results, resource use and error rates. No measure names a customer or carries record content, document content or free text. Logs stay in the environment. We publish the list so a customer can read what leaves.

## PostgreSQL

PostgreSQL runs a single primary, set up so that growing into Citus changes configuration and moves no data. Which setup does that is open, and its answer may revise the operator choice of [#16](https://github.com/JimLundin/orchestra/issues/16). [#37](https://github.com/JimLundin/orchestra/issues/37) Until then, CloudNativePG runs the primary on every Kubernetes deployment target. A managed service such as Azure Database for PostgreSQL flexible server takes its place where a deployment target provides one. The chart then renders no database and reads the connection from an existing Secret.

The shell runs Absurd's cleanup on a timer, so no deployment target needs `pg_cron`.

Document bytes go to the cloud's object store under the [document store commit](records.md#document-store-commit).

## Backups and restore

The operator archives base backups and the write-ahead log to the environment's object store. Any recovery point restores a decision and the outbox record for its wakeup together, because they share one transaction under the [workflow runtime contract](records.md#workflow-runtime-contract). Before returning protected material from a restore, reconcile revocations against current authority. A restored grant may predate a revocation. [Pilot results](verification/README.md#pilot-on-one-primary)

Tearing down the cluster stack leaves the data stack, so the backups survive teardown. A restore creates a new cluster stack with a `recovery` value that names the data stack's archive. The chart then starts the database from that archive in place of an empty one. [#16](https://github.com/JimLundin/orchestra/issues/16)

A CloudNativePG restore into a fresh cluster must repeat the decision, citation and wakeup checks of the StackGres restore. [#16](https://github.com/JimLundin/orchestra/issues/16) [Scaling past one primary](scaling.md#4-deploy-and-recover-the-cluster) covers the restore of several Citus writers.

## On premises

On a customer's premises, the customer provisions the machines and runs K3s on them. The customer applies one manifest that installs Flux, and Flux pulls the chart and values over outbound connections. A Kubernetes Secret is the secret-store provider. An S3-compatible store inside the cluster holds documents and backups. Which store runs there is open. [#38](https://github.com/JimLundin/orchestra/issues/38)
