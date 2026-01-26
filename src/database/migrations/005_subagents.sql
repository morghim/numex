-- Subagents table
-- Stores subagent configurations for tasks
CREATE TABLE IF NOT EXISTS subagents (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  specialization TEXT NOT NULL,
  prompt TEXT NOT NULL,
  tools TEXT, -- JSON array
  model TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, running, completed, failed
  output TEXT,
  error TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_subagents_task ON subagents(task_id);
CREATE INDEX IF NOT EXISTS idx_subagents_project ON subagents(project_id);
CREATE INDEX IF NOT EXISTS idx_subagents_status ON subagents(status);
