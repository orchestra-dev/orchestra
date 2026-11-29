# Deploying Orchestra

One definition in the repository deploys one environment. An environment is one isolated deployment of Orchestra, such as the pilot or one customer's. A deployment target is the kind of place an environment runs. The first deployment targets are AKS on Azure, EKS on AWS and K3s on a customer's premises. [Glossary](../GLOSSARY.md)

The definition uses an existing tool wherever one does the job. We write our own code only where no tool does. Helm, Pulumi, Flux, the PostgreSQL operator, the OpenTelemetry Collector and each cloud's identity and secret services do the work below.

Every part of an environment has a local default that runs in any Kubernetes cluster. A deployment target replaces a default with its cloud's native service where one exists. On premises, an environment runs on the defaults alone. The management plane creates, upgrades and tears down environments by running this definition, and its design is open. [#39](https://github.com/JimLundin/orchestra/issues/39)

## The chart

A Helm chart holds the API and worker deployments, configuration, network policies, the PostgreSQL resource and the check job. Each deployment target has its own values file. The build generates the chart's `values.schema.json` from the Effect Schema of the deployment configuration, so the shell and the chart check the same type. The chart takes references to existing Secrets and never secret values. The chart's defaults are the local defaults, and each deployment target's values file swaps in its cloud's services. [#15](https://github.com/JimLundin/orchestra/issues/15)

`deploy/chart` is the chart. `values.yaml` holds the local defaults, and `values-aks.yaml`, `values-eks.yaml` and `values-k3s.yaml` hold each deployment target's. `deploy/config` holds the Effect Schema of the values, with the deployment configuration that the shell reads from `/etc/orchestra/configuration.json`. `npm run generate -w @orchestra/config` writes `values.schema.json` from it as Draft 07, and a test fails while the committed file differs. The schema refuses any key it doesn't name, so a values file can't carry a secret value beside a Secret's name.

One NetworkPolicy denies every pod in the release's namespace all traffic. The others let every pod look up names in the cluster's DNS, and let the gateway's namespace and the check job reach the API. The check job is a Helm test, so `helm test` runs it. Its program is `deploy/check`, which passes once the API answers healthy within its deadline. `deploy/tools/install.sh` installs the pinned Helm, kubectl and k3d that the chart's tests run.

## The Pulumi program

A Pulumi program in TypeScript creates what lives outside the cluster. Each cloud sits behind one interface for the cluster, the object store, the registry, the secret store and workload identity. The program implements that interface for Azure and for AWS from the start. It also supports several database writers from the start, so growing past one primary changes values and adds no module. [Scaling past one primary](scaling.md)

Each environment has three Pulumi stacks. The account stack creates the storage for the environment's Pulumi state and the key that encrypts Pulumi's secrets, in the environment's own account. Its own state is small and sits in the organisation's bootstrap storage. The data stack holds the object store bucket and the backups. The cluster stack holds the cluster, its network, its identities and Flux. The data and cluster stacks keep their state in the environment's own account, a customer's own included. On Azure the state is in Azure Blob Storage with a Key Vault key, and on AWS it is in S3 with a KMS key.

Pulumi doesn't run on premises. The customer provisions the machines and the cluster.

## Accounts and the bootstrap

The Pulumi program takes the cloud account and the identity it deploys with as inputs. An account the management plane creates and a customer's own account use the same program. A customer who brings their own account grants us a federated role. How the customer grants and revokes that role is open. [#39](https://github.com/JimLundin/orchestra/issues/39)

Each cloud organisation needs one bootstrap. Someone with billing and role rights runs it once. The bootstrap creates the deploy identity, its trust in GitHub's OIDC issuer and its role. The deploy workflow runs every later step.

`deploy/bootstrap` is the bootstrap's Pulumi program. Its stack configuration names the repository, the protected GitHub environments and, on Azure, the management group that holds the environments' subscriptions. On Azure it creates a user-assigned managed identity as the deploy identity, with one federated credential for each protected environment. Each credential trusts GitHub's OIDC issuer for the subject `repo:<owner>/<name>:environment:<environment>`, so a job outside those environments can't sign in. The deploy identity gets Contributor and Role Based Access Control Administrator on the management group, Storage Blob Data Contributor on the state container and Key Vault Crypto User on the key that encrypts Pulumi's secrets. The storage account accepts no shared key and no public blob access.

The program writes nothing to GitHub. Its one output, `variables`, holds the client, tenant and subscription IDs, the state backend URL and the secrets provider URL, none of them secret. Whoever runs the bootstrap sets them as each protected environment's GitHub variables. The `sign-in` workflow then signs in through OIDC from a protected environment and previews an empty stack in the state backend.

The bootstrap's own state starts in a local backend, since the storage it creates doesn't exist yet. After the first run, the operator moves the stack into the new container with `pulumi stack export` and `pulumi stack import`.

## Delivery

A GitHub Actions workflow runs Pulumi. It signs in to the cloud with GitHub's OIDC token and holds no stored cloud credential. Each environment is a protected GitHub environment, so a workflow run against it waits for the owner's approval. The deploy, destroy and restore workflows all run this way.

Flux installs everything inside the cluster: the PostgreSQL operator, cert-manager, the gateway and the chart, in that order. Pulumi can install Kubernetes resources too, but only by calling the cluster's Kubernetes API, and Flux works the same on premises. Flux installing the chart revises [#15](https://github.com/JimLundin/orchestra/issues/15), and Flux installing the operator revises [#16](https://github.com/JimLundin/orchestra/issues/16). Flux opens outbound connections only, and no step calls the cluster's Kubernetes API from outside the environment. On Azure, Pulumi installs Flux through the AKS Flux extension. How Pulumi installs Flux on EKS is open. [#40](https://github.com/JimLundin/orchestra/issues/40)

We run one central registry. It holds the chart and the images, which carry no customer data. CI pushes to it through OIDC, and every environment pulls from it. The chart pins each image by digest. Each environment's values stay in its own account. How an environment signs in to the registry is open. [#58](https://github.com/JimLundin/orchestra/issues/58)

## Isolation and the public endpoint

Environments share no data. Each has its own cloud account or premises, cluster, database, object store and secret store.

The only public endpoint is HTTPS ingress for the browser and the API. The Kubernetes API, the database, the object store and the secret store accept no connection from outside the environment. Private endpoints and a private cluster API close them. Envoy Gateway serves the ingress, and cert-manager issues its certificates as the local default. Where a cloud provides its own certificate service, the deployment target uses it in place of cert-manager. [#41](https://github.com/JimLundin/orchestra/issues/41)

## Identity and secrets

Pods reach the object store and the secret store through the cloud's workload identity. Azure Workload Identity provides it on Azure and EKS Pod Identity on AWS. The chart takes the service account's identity annotation from the values file. No storage key sits in a cloud cluster.

A provider that can't federate, such as one that calls a model API with a key, gets its secret through the secret store when it uses it. Azure Key Vault and AWS Secrets Manager are the secret store's providers on the clouds, and a Kubernetes Secret is the local default.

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

On a customer's premises, the customer provisions the machines and runs K3s on them. The customer applies one manifest that installs Flux, and Flux pulls the chart and values over outbound connections. The environment runs on the local defaults. A Kubernetes Secret is the secret store's provider. An S3-compatible store inside the cluster holds documents and backups. SeaweedFS is that store, and a customer can bring their own S3-compatible store through the values file. [#38](https://github.com/JimLundin/orchestra/issues/38)
