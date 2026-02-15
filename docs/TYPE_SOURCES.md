# Type Sources: Webhook vs GraphQL

This doc clarifies where GitHub-related types live and when to use each, so webhook payload types stay separate from GraphQL/API types.

## Webhook payload types — `src/webhook/webhook.types.ts`

- **Use for:** Incoming GitHub webhook request bodies and anything derived from them (handler arguments, parsed `issue` / `comment` / `pull_request` from `req.body`).
- **Characteristics:** Minimal shapes; optional fields; index signatures (`[key: string]: unknown`) to allow extra payload fields. Names: `GitHubWebhookPayload`, `GitHubUser`, `GitHubIssue`, `GitHubComment`, `GitHubPullRequest`, `GitHubReview`, plus command types (`MentionCommandPayload`, etc.).
- **Import from:** `../../webhook/index.js` or `../webhook.types.js` (within webhook module).

## GraphQL/API types — `src/types/index.ts`

- **Use for:** Responses from the GitHub GraphQL API (e.g. `graphql()` in root `index.ts`), and any code that works with those response shapes (e.g. `github-action-prompts.ts`).
- **Characteristics:** Full, normalized shapes: `author: GitHubAuthor`, `comments: { nodes: [...] }`, string IDs like `id` / `databaseId`, `createdAt`, etc.
- **Import from:** `./src/types/index.js` or `../types/index.js`.

## Where they differ

| Concept     | Webhook (`webhook.types.ts`)     | GraphQL (`src/types`)                |
|------------|-----------------------------------|--------------------------------------|
| Issue      | `number`, optional `title`/`body` | `title`, `body`, `author`, `createdAt`, `state`, `comments.nodes` |
| Comment    | `id?`, `body?`, `user?`           | `id`, `databaseId`, `body`, `author`, `createdAt` |
| PR         | `number`, `head`/`base` ref/sha   | `baseRefName`, `headRefName`, `headRefOid`, `author`, `files.nodes`, etc. |
| User       | `id?`, `login?`, `type?`         | `GitHubAuthor`: `login`, `name?`     |

**Rule:** Use webhook types only in webhook routes and handlers. Use GraphQL types for GraphQL client code and prompts that consume API responses.
