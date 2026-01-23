-- Metrics tables
-- Agent performance metrics
CREATE TABLE IF NOT EXISTS agent_metrics (
  agent_id TEXT PRIMARY KEY,
  total_tasks INTEGER DEFAULT 0,
  completed_tasks INTEGER DEFAULT 0,
  failed_tasks INTEGER DEFAULT 0,
  total_duration INTEGER DEFAULT 0, -- milliseconds
  last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
);

-- Task execution metrics
CREATE TABLE IF NOT EXISTS task_metrics (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  duration INTEGER NOT NULL, -- milliseconds
  success INTEGER NOT NULL DEFAULT 1, -- 1 = success, 0 = failed
  resource_usage TEXT, -- JSON: { tokens, apiCalls }
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
);

-- Cost metrics
CREATE TABLE IF NOT EXISTS cost_metrics (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL, -- ISO date string
  agent_id TEXT,
  project_id TEXT,
  cost REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  breakdown TEXT, -- JSON: [{ model, tokens, cost }]
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_task_metrics_task ON task_metrics(task_id);
CREATE INDEX IF NOT EXISTS idx_task_metrics_agent ON task_metrics(agent_id);
CREATE INDEX IF NOT EXISTS idx_task_metrics_created ON task_metrics(created_at);
CREATE INDEX IF NOT EXISTS idx_cost_metrics_date ON cost_metrics(date);
CREATE INDEX IF NOT EXISTS idx_cost_metrics_agent ON cost_metrics(agent_id);
CREATE INDEX IF NOT EXISTS idx_cost_metrics_project ON cost_metrics(project_id);
