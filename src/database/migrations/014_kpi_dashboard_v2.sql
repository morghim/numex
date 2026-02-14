-- KPI Dashboard V2
-- Adds normalized events/tables for first-pass success, reopen rate,
-- suggestion acceptance, rule effectiveness, skill ROI, and cost per successful task.

CREATE TABLE IF NOT EXISTS kpi_task_outcomes (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  task_id TEXT NOT NULL,
  task_type TEXT DEFAULT 'general',
  first_pass_success INTEGER DEFAULT 0,     -- 1 yes, 0 no
  reopened INTEGER DEFAULT 0,               -- 1 yes, 0 no
  successful INTEGER DEFAULT 0,             -- 1 yes, 0 no
  total_cost REAL DEFAULT 0,
  token_cost REAL DEFAULT 0,
  runtime_ms INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS suggestion_events (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  task_id TEXT,
  stage TEXT NOT NULL,                      -- pre, during, post
  suggestion TEXT NOT NULL,
  accepted INTEGER DEFAULT 0,               -- 1 accepted, 0 rejected
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rule_effectiveness_events (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  task_id TEXT,
  rule_id TEXT NOT NULL,
  enabled INTEGER DEFAULT 1,
  prevented_failure INTEGER DEFAULT 0,
  failure_type TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS skill_roi_events (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  task_id TEXT,
  skill_id TEXT NOT NULL,
  baseline_cycle_time_ms INTEGER DEFAULT 0,
  observed_cycle_time_ms INTEGER DEFAULT 0,
  regressions_prevented INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS kpi_snapshots (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  metrics_json TEXT NOT NULL,               -- JSON payload of computed KPIs
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_kpi_task_outcomes_project_time
  ON kpi_task_outcomes(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_kpi_task_outcomes_type
  ON kpi_task_outcomes(task_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_suggestion_events_stage
  ON suggestion_events(stage, accepted, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rule_effectiveness_rule
  ON rule_effectiveness_events(rule_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_skill_roi_skill
  ON skill_roi_events(skill_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_kpi_snapshots_project_period
  ON kpi_snapshots(project_id, period_start, period_end);
