# How Context is Passed to Agents

This document explains the complete flow of how context is passed to agents in the workflow system.

## Overview

Context is passed to agents through an **enhanced prompt** that combines:
1. The original user prompt
2. Knowledge base context (task-specific and related entries)
3. Workflow rules and guidance

## Flow Diagram

```
User Prompt
    ↓
Agent Coordination Workflow
    ↓
[Step 6] Get Task Context from Knowledge Base
    ↓
[Step 7] Build Enhanced Prompt
    ↓
[Step 8] Pass Enhanced Prompt to Agent
    ↓
Cursor Agent Service (spawnAgentAndCollectResponse)
    ↓
Agent Execution
```

## Detailed Steps

### Step 1: Workflow Entry Point

**File:** `src/temporal/workflows/agent-coordination.workflow.ts`

The workflow receives:
- `workspacePath`: Project workspace path
- `taskId`: Task identifier
- `prompt`: Original user prompt

```typescript
export async function agentCoordinationWorkflow(
  input: AgentCoordinationInput
): Promise<AgentCoordinationOutput>
```

### Step 2: Load Knowledge Base Context

**Location:** Lines 285-291 in `agent-coordination.workflow.ts`

```typescript
// Get task context from knowledge base
log.info('📚 Step 6: Loading knowledge base context', { taskId: input.taskId });
const context = await getTaskContextActivity(input.workspacePath, input.taskId);
```

**Activity:** `getTaskContextActivity` in `src/temporal/activities/knowledge-base.activities.ts`

**Service:** `knowledgeBaseService.getTaskContext()` in `src/services/knowledge-base.service.ts`

**What it retrieves:**
1. **Task-specific entries**: Knowledge base entries directly linked to the task
2. **Dependency entries**: Entries from related tasks (dependencies)
3. **Recent project entries**: Last 10 entries from the same project for general context

**Implementation details:**
```typescript
// From knowledge-base.service.ts lines 154-198
async getTaskContext(workspacePath: string, taskId: string): Promise<KnowledgeBaseEntry[]> {
  // 1. Get entries for this task
  const taskEntries = kbRepo.getByTask(taskId);
  
  // 2. Get entries for related tasks (dependencies)
  for (const depId of task.dependencies) {
    const depEntries = kbRepo.getByTask(depId);
    relatedEntries.push(...depEntries);
  }
  
  // 3. Get recent entries from same project
  const recentEntries = kbRepo.getByProject(project.id).slice(0, 10);
  
  // 4. Combine and deduplicate
  return uniqueEntries;
}
```

### Step 3: Build Enhanced Prompt

**Location:** Lines 293-320 in `agent-coordination.workflow.ts`

The enhanced prompt is built in three parts:

#### Part 1: Original Prompt
```typescript
let enhancedPrompt = input.prompt;
```

#### Part 2: Knowledge Base Context
```typescript
if (context.length > 0) {
  const contextInfo = context
    .map((entry: any) => {
      return `[${entry.contentType.toUpperCase()}] ${JSON.stringify(entry.content, null, 2)}`;
    })
    .join('\n\n');
  enhancedPrompt = `${input.prompt}\n\n=== CONTEXT FROM KNOWLEDGE BASE ===\n${contextInfo}`;
}
```

**Format:**
- Each context entry is formatted as: `[CONTENT_TYPE] {JSON content}`
- Multiple entries are separated by double newlines
- All context is prefixed with `=== CONTEXT FROM KNOWLEDGE BASE ===`

#### Part 3: Workflow Rules
```typescript
const workflowGuidance: string[] = [
  'Use conventional commits with clear scope and small, reviewable changes.',
  isShortTask
    ? 'This is a short task: implement the plan and commit directly without creating a PR.'
    : 'This is a longer/complex task: create a draft PR after the first commit and continue pushing small commits linked to the issue.',
];
if (githubIssueNumber) {
  workflowGuidance.push(`Reference issue #${githubIssueNumber} in commits and PR title/body.`);
}
enhancedPrompt = `${enhancedPrompt}\n\n=== WORKFLOW RULES ===\n${workflowGuidance.join('\n')}`;
```

**Final Enhanced Prompt Structure:**
```
{original user prompt}

=== CONTEXT FROM KNOWLEDGE BASE ===
[CONTENT_TYPE_1] {entry content as JSON}
[CONTENT_TYPE_2] {entry content as JSON}
...

=== WORKFLOW RULES ===
- Use conventional commits with clear scope and small, reviewable changes.
- {Task type guidance}
- {Issue reference if applicable}
```

### Step 4: Pass to Agent

**Location:** Lines 407-410 in `agent-coordination.workflow.ts`

```typescript
const response = await getAgentResponseActivity(enhancedPrompt, agentWorkspacePath, {
  resumeSessionId: task.sessionId || undefined,
  timeout: 10 * 60 * 1000, // 10 minutes
});
```

**Activity:** `getAgentResponseActivity` in `src/temporal/activities/agent.activities.ts`

**Service:** `cursorAgentService.spawnAgentAndCollectResponse()` in `src/services/cursor-agent.service.ts`

### Step 5: Agent Execution

**Location:** `src/services/cursor-agent.service.ts` lines 154-268

The enhanced prompt is passed directly to the Cursor agent CLI:

```typescript
const fullCmd = `${baseCmd} --output-format stream-json ${this.escapeShell(prompt)}`;
```

The agent receives the complete enhanced prompt including:
- Original user instructions
- All knowledge base context
- Workflow rules and guidance

## Context Entry Structure

Knowledge base entries have the following structure:

```typescript
interface KnowledgeBaseEntry {
  id: string;
  projectId: string;
  taskId?: string;
  agentId?: string;
  contentType: string;  // e.g., 'code', 'documentation', 'error', 'solution'
  content: any;          // JSON-serializable content
  createdAt: string;
}
```

## Example Enhanced Prompt

```
Fix the authentication bug in the login component.

=== CONTEXT FROM KNOWLEDGE BASE ===
[CODE] {
  "file": "src/components/Login.tsx",
  "issue": "Token expiration not handled",
  "previousAttempt": "Added try-catch but still failing"
}
[ERROR] {
  "error": "TokenExpiredError",
  "stack": "...",
  "timestamp": "2024-01-15T10:30:00Z"
}

=== WORKFLOW RULES ===
- Use conventional commits with clear scope and small, reviewable changes.
- This is a short task: implement the plan and commit directly without creating a PR.
- Reference issue #123 in commits and PR title/body.
```

## Key Files

1. **Workflow:** `src/temporal/workflows/agent-coordination.workflow.ts`
   - Lines 285-320: Context loading and prompt enhancement

2. **Activity:** `src/temporal/activities/knowledge-base.activities.ts`
   - Lines 43-68: `getTaskContextActivity`

3. **Service:** `src/services/knowledge-base.service.ts`
   - Lines 154-198: `getTaskContext` method

4. **Agent Service:** `src/services/cursor-agent.service.ts`
   - Lines 154-268: `spawnAgentAndCollectResponse` method

## Adding Context to Knowledge Base

To add context that will be passed to agents:

1. **Via Activity:**
```typescript
await addKnowledgeEntryActivity(workspacePath, {
  taskId: 'task-123',
  contentType: 'code',
  content: { /* your context data */ }
});
```

2. **Via Service:**
```typescript
await knowledgeBaseService.addEntry(workspacePath, {
  taskId: 'task-123',
  contentType: 'code',
  content: { /* your context data */ }
});
```

## Context Retrieval Strategy

The system retrieves context using a **three-tier approach**:

1. **Direct Task Context**: Entries explicitly linked to the task
2. **Dependency Context**: Entries from dependent tasks
3. **Project Context**: Recent entries from the same project (last 10)

This ensures agents have:
- **Relevant** context (task-specific)
- **Related** context (dependencies)
- **General** context (project-wide patterns)

## Notes

- Context is **automatically** retrieved and included in every agent execution
- Context entries are **deduplicated** by ID
- Context is formatted as **JSON** for structured data
- The enhanced prompt includes **workflow rules** to guide agent behavior
- Context is **prepended** to the original prompt, so agents see it first
