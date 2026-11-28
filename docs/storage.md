# PostgreSQL storage

The pilot runs one PostgreSQL 18 primary with no replicas. It holds every stream, record, reference and reservation, and the Absurd queue. One transaction can therefore cover any append and the wakeup it schedules. [Scaling past one primary](scaling.md)

## Transactions

The public contract addresses a record by its UUID. The primary enforces a unique position within each stream. Appending advances the stream counter and writes the history, outgoing references and applicable reservations in one transaction. A foreign key checks that each reference target exists.

A reservation belongs to the stream that owns the uniqueness rule. Two runs requesting the same external publication use one shared operation owner. The provider must verify the intended operation on retry. The tested approval writes its decision, its citations and its Absurd wakeup in the same transaction. [Approval fixture](verification/approval-shard-move-trial.zip)

## Documents and binary evidence

A document stream holds a record per immutable revision. Its manifest names the exact byte version, media type, length and SHA-256 digest. An authorized reader can cite that record or a page or byte range within it. Every download, range request and search snippet uses the current source-access policy. A newer upload gets a new revision.

The pilot stores document bytes with the `pgs3` extension on the primary. The document store provider can commit an object version and its revision together. Retain every cited object version. Bounded memory during downloads remains open. [Extension limits](https://github.com/pgsty/pgs3/blob/v0.1.2/docs/known-limitations.md) · [Pilot results](verification/README.md#pilot-on-one-primary)

## Recovery

Archive base backups and WAL for the primary in S3-compatible storage. A decision, its citations and its wakeup commit in one transaction, so any recovery point restores all three or none. Before returning protected material from a restore, reconcile revocations against current authority. A restored grant may predate a revocation. In the single-primary trial, a physical backup restored a `pgs3` object and its digest. [Pilot results](verification/README.md#pilot-on-one-primary)
