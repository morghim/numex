-- Command runs table (idempotency for comment-triggered commands)
CREATE TABLE IF NOT EXISTS command_runs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  repo TEXT NOT NULL,
  target_type TEXT NOT NULL, -- issue | pr
  target_number INTEGER NOT NULL,
  command TEXT NOT NULL, -- /review | /plan | /fix
  command_key TEXT NOT NULL UNIQUE,
  source_comment_id TEXT,
  source_comment_url TEXT,
  status TEXT NOT NULL, -- processing | done | failed
  result_url TEXT,
  result_json TEXT, -- JSON
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_command_runs_project ON command_runs(project_id);
CREATE INDEX IF NOT EXISTS idx_command_runs_key ON command_runs(command_key);

