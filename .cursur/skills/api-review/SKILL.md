---
name: api-review
description: Review API routes and request/response shapes. Use when reviewing PRs touching src/api/ or *routes*, or when the user asks for API review.
---
# API Review

Review API routes and request/response shapes for consistency, validation, and best practices.

## When to use

- PRs touching `src/api/` or files matching `*routes*`
- User asks for API review or route review

## Instructions

1. Identify changed or new routes (Express handlers, request/response types).
2. Check request validation (query, params, body) and error handling.
3. Check response shape and status codes.
4. Ensure auth/middleware usage where required.
5. Note any breaking changes or missing tests.

## Examples

- Review new POST endpoint: validate body schema, 201/400/500 handling, response shape.
- Review route refactor: ensure existing behavior and types are preserved.
