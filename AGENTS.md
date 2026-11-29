# Language

Orchestra's code is TypeScript. It follows the standards' TypeScript profile, and `typescript/check.sh commit` from the standards checkout passes on it before each commit. The root `package.json` lists the packages as npm workspaces.

# Database access

Keep handwritten SQL text out of Orchestra code, including raw queries, SQL template tags and string fragments. Use a typed ORM or query builder for persistence and the package SDK for worker execution. A typed ORM binding to a released database function can participate in a transaction owned by the application.
