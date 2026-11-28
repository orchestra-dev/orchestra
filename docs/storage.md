# PostgreSQL storage

The pilot runs one PostgreSQL 18 primary with no replicas. It holds every stream, record, reference and reservation, and the outbox the shell relays to the workflow runtime. Absurd keeps its queue in a separate database on the same primary. One transaction can therefore cover any append and the outbox record for the wakeup it schedules. [Scaling past one primary](scaling.md)

## Transactions

The public contract addresses a record by its UUID. The primary enforces a unique position within each stream. Appending advances the stream counter and writes the history, outgoing references and applicable reservations in one transaction. A foreign key checks that each reference target exists.

A reservation belongs to the stream that owns the uniqueness rule. Two runs requesting the same external publication use one shared operation owner. The provider must verify the intended operation on retry. The shell writes an accepted decision, its citations and the outbox record for its wakeup in the same transaction. That commit was tested on a multi-writer fixture, and [#24](https://github.com/JimLundin/orchestra/issues/24) re-verifies it through the outbox on one primary. [Pilot results](verification/README.md#pilot-on-one-primary)

## Documents and binary evidence

A document stream holds a record per immutable revision. Its manifest names the exact byte version, media type, length and SHA-256 digest. An authorized reader can cite that record or a page or byte range within it. Every download, range request and search snippet uses the current source-access policy. A newer upload gets a new revision.

The pilot stores document bytes with the `pgs3` extension on the primary. The object and its revision record commit without a shared transaction. [Document store commit](records.md#document-store-commit) Retain every cited object version. Bounded memory during downloads remains open. [Extension limits](https://github.com/pgsty/pgs3/blob/v0.1.2/docs/known-limitations.md) · [Pilot results](verification/README.md#pilot-on-one-primary)

## Recovery

Archive base backups and WAL for the primary in S3-compatible storage. A decision, its citations and its wakeup's outbox record commit in one transaction, so any recovery point restores all three or none. Before returning protected material from a restore, reconcile revocations against current authority. A restored grant may predate a revocation. In the single-primary trial, a physical backup restored a `pgs3` object and its digest. [Pilot results](verification/README.md#pilot-on-one-primary)
