-- Rules and Skills V2
-- Adds adaptive metadata, conflict resolution domains, and versioned skill rollback support.

ALTER TABLE auto_rules ADD COLUMN confidence REAL DEFAULT 0.5;
ALTER TABLE auto_rules ADD COLUMN priority INTEGER DEFAULT 50;
ALTER TABLE auto_rules ADD COLUMN ttl_hours INTEGER;
ALTER TABLE auto_rules ADD COLUMN source TEXT;                 -- human, pr_review, build_failure, lint_failure, auto_mined
ALTER TABLE auto_rules ADD COLUMN last_hit_at TEXT;
ALTER TABLE auto_rules ADD COLUMN impact_delta REAL DEFAULT 0;
ALTER TABLE auto_rules ADD COLUMN conflict_domain TEXT DEFAULT 'correctness'; -- security, correctness, style
ALTER TABLE auto_rules ADD COLUMN disabled_reason TEXT;

-- Expand status lifecycle (draft, active, disabled, archived, expired)
-- Existing column remains; values are handled at service level.

ALTER TABLE auto_skills ADD COLUMN trigger_definition TEXT;    -- JSON
ALTER TABLE auto_skills ADD COLUMN preconditions TEXT;         -- JSON
ALTER TABLE auto_skills ADD COLUMN execution_steps TEXT;       -- JSON
ALTER TABLE auto_skills ADD COLUMN validation_checks TEXT;     -- JSON
ALTER TABLE auto_skills ADD COLUMN metrics_json TEXT;          -- JSON
ALTER TABLE auto_skills ADD COLUMN version INTEGER DEFAULT 1;
ALTER TABLE auto_skills ADD COLUMN rollback_to_version INTEGER;
ALTER TABLE auto_skills ADD COLUMN scope TEXT DEFAULT 'project';
ALTER TABLE auto_skills ADD COLUMN last_promoted_at TEXT;
ALTER TABLE auto_skills ADD COLUMN last_rolled_back_at TEXT;
ALTER TABLE auto_skills ADD COLUMN roi_delta REAL DEFAULT 0;

CREATE TABLE IF NOT EXISTS skill_versions (
  id TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  skill_content TEXT NOT NULL,
  trigger_definition TEXT,
  preconditions TEXT,
  execution_steps TEXT,
  validation_checks TEXT,
  metrics_json TEXT,
  baseline_effectiveness REAL DEFAULT 0,
  baseline_cycle_time_ms INTEGER DEFAULT 0,
  rollout_status TEXT DEFAULT 'candidate',      -- candidate, active, rolled_back, archived
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(skill_id, version),
  FOREIGN KEY (skill_id) REFERENCES auto_skills(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS rule_conflict_events (
  id TEXT PRIMARY KEY,
  task_id TEXT,
  project_id TEXT,
  selected_rule_id TEXT,
  dropped_rule_id TEXT,
  reason TEXT,                                 -- precedence/security/correctness/style/confidence/ttl
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_auto_rules_policy
  ON auto_rules(status, conflict_domain, priority DESC, confidence DESC);

CREATE INDEX IF NOT EXISTS idx_auto_rules_expiry
  ON auto_rules(ttl_hours, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_auto_skills_policy
  ON auto_skills(status, effectiveness_score DESC, version DESC);

CREATE INDEX IF NOT EXISTS idx_skill_versions_lookup
  ON skill_versions(skill_id, version DESC, rollout_status);
