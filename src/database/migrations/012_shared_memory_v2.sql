-- Shared Memory V2
-- Adds episodic memory, retrieval traceability, and scope metadata.

CREATE TABLE IF NOT EXISTS memory_scopes (
  id TEXT PRIMARY KEY,
  scope_type TEXT NOT NULL,            -- global, org, project, task, agent_session
  scope_key TEXT NOT NULL,
  project_id TEXT,
  org_key TEXT,
  task_id TEXT,
  agent_session_id TEXT,
  metadata TEXT,                       -- JSON
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(scope_type, scope_key)
);

CREATE TABLE IF NOT EXISTS experiences (
  id TEXT PRIMARY KEY,
  run_id TEXT,
  project_id TEXT,
  task_id TEXT,
  agent_id TEXT,
  memory_scope_id TEXT,
  stage TEXT,                          -- planning, coding, review, build, todo_loop
  input_payload TEXT NOT NULL,         -- JSON
  retrieved_context TEXT,              -- JSON
  applied_rules TEXT,                  -- JSON
  applied_skills TEXT,                 -- JSON
  tool_calls TEXT,                     -- JSON
  diff_summary TEXT,
  verification TEXT,                   -- JSON
  human_feedback TEXT,                 -- JSON
  cost TEXT,                           -- JSON
  duration_ms INTEGER,
  confidence REAL,
  outcome TEXT,                        -- success, failed, partial, escalated
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (memory_scope_id) REFERENCES memory_scopes(id)
);

CREATE TABLE IF NOT EXISTS experience_artifacts (
  id TEXT PRIMARY KEY,
  experience_id TEXT NOT NULL,
  artifact_type TEXT NOT NULL,         -- patch, log, test_report, pr_link, review
  artifact_ref TEXT,
  metadata TEXT,                       -- JSON
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (experience_id) REFERENCES experiences(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS retrieval_events (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  task_id TEXT,
  agent_id TEXT,
  query_text TEXT NOT NULL,
  scope_chain TEXT,                    -- JSON
  filters TEXT,                        -- JSON
  result_entry_ids TEXT,               -- JSON
  policy_breakdown TEXT,               -- JSON
  latency_ms INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Knowledge base additions for scope-aware policy retrieval
ALTER TABLE knowledge_base ADD COLUMN scope_type TEXT DEFAULT 'project';
ALTER TABLE knowledge_base ADD COLUMN scope_key TEXT;
ALTER TABLE knowledge_base ADD COLUMN success_score REAL DEFAULT 0.5;
ALTER TABLE knowledge_base ADD COLUMN last_used_at TEXT;

CREATE INDEX IF NOT EXISTS idx_memory_scopes_type_key
  ON memory_scopes(scope_type, scope_key);

CREATE INDEX IF NOT EXISTS idx_experiences_project_task
  ON experiences(project_id, task_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_experiences_outcome
  ON experiences(outcome, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_experience_artifacts_experience
  ON experience_artifacts(experience_id, artifact_type);

CREATE INDEX IF NOT EXISTS idx_retrieval_events_project_task
  ON retrieval_events(project_id, task_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_knowledge_base_scope
  ON knowledge_base(scope_type, scope_key, created_at DESC);
