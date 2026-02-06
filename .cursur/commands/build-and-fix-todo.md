---
name: build-and-fix-todo
description: Run yarn build; if it fails, add a todo task via Task List MCP on how to fix it, using the same task list ID.
---

# build-and-fix-todo

Run the project build with `yarn build`. If the build fails, add a todo task to the **same task list** (same list ID) via the Task List MCP, describing how to fix the build.

## Instructions

1. **Run the build**
   - In the project root, run: `yarn build`
   - Capture full stdout and stderr.

2. **If the build succeeds**
   - Report success to the user. Do not create any todo.

3. **If the build fails**
   - **Determine the current task list ID** (same list to add the todo to):
     - If the user provided a list ID (e.g. "list id xyz" or "use list ..."), use that.
     - Otherwise, use Task List MCP: call `list_all_lists` and pick the list that matches the current project/context (e.g. by `projectTag` or title), or use the most recently used list if the user has been working in one.
     - If no list exists or is ambiguous, create a list with `create_list` (e.g. title "Build fixes" and optional `projectTag`) and use its ID, or ask the user for the list ID.
   - **Add a todo task** via Task List MCP `add_task`:
     - **listId**: the list ID from the step above (same task list).
     - **title**: e.g. "Fix yarn build failures"
     - **description**: Include the relevant part of the build error output and clear steps to fix it (e.g. which command failed, which file/line, and what to change).
     - **priority**: e.g. 4 (high) or 5 (critical) if the build is blocking.
     - Optionally set **exitCriteria** (e.g. "yarn build completes with exit code 0") and **tags** (e.g. `["build", "fix"]`).

4. **Reply to the user**
   - Say that the build failed, that a todo was added to the same task list (and which list if useful), and give a short summary of the failure and the fix task.
