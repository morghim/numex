-- Plan validations table (Issue #90: human validation timeout/skip and result storage)
-- Stores validation result + timestamp so "create issues from plan" can gate on it.
CREATE TABLE IF NOT EXISTS plan_validations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  repo TEXT NOT NULL,
  issue_number INTEGER NOT NULL,
  plan_completed_at TEXT NOT NULL, -- ISO timestamp when planning workflow completed
  validation_result TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected | skipped
  validation_result_at TEXT, -- ISO timestamp when result was set (null if pending)
  reason TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(project_id, task_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_plan_validations_task ON plan_validations(task_id);
CREATE INDEX IF NOT EXISTS idx_plan_validations_repo_issue ON plan_validations(repo, issue_number);
