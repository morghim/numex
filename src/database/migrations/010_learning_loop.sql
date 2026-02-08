-- Learning Loop Migration
-- Adds tables for task pattern detection, auto-skill generation,
-- auto-rule generation, skill effectiveness tracking, and vector embeddings.

-- Track completed task patterns for skill auto-generation
CREATE TABLE IF NOT EXISTS task_patterns (
  id TEXT PRIMARY KEY,
  pattern_hash TEXT NOT NULL,
  pattern_keywords TEXT NOT NULL,       -- JSON array of extracted keywords
  pattern_files TEXT,                   -- JSON array of common file patterns
  pattern_commands TEXT,                -- JSON array of commands agents used
  occurrence_count INTEGER DEFAULT 1,
  last_task_id TEXT,
  last_task_title TEXT,
  project_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(pattern_hash, project_id)
);

-- Auto-generated skills with effectiveness tracking
CREATE TABLE IF NOT EXISTS auto_skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_pattern_id TEXT NOT NULL,
  skill_content TEXT NOT NULL,
  times_applied INTEGER DEFAULT 0,
  times_succeeded INTEGER DEFAULT 0,
  times_failed INTEGER DEFAULT 0,
  effectiveness_score REAL DEFAULT 0.0,
  status TEXT DEFAULT 'draft',          -- draft, active, disabled, archived
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (source_pattern_id) REFERENCES task_patterns(id)
);

-- Auto-generated rules from PR review feedback
CREATE TABLE IF NOT EXISTS auto_rules (
  id TEXT PRIMARY KEY,
  rule_name TEXT NOT NULL,
  rule_content TEXT NOT NULL,
  source_type TEXT NOT NULL,            -- pr_review, build_failure, error_pattern
  source_pattern TEXT NOT NULL,
  occurrence_count INTEGER DEFAULT 1,
  project_id TEXT,
  scope TEXT DEFAULT 'project',         -- project, global
  file_glob TEXT,
  status TEXT DEFAULT 'draft',          -- draft, active
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Skill application tracking (link skills to task outcomes)
CREATE TABLE IF NOT EXISTS skill_applications (
  id TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  applied_at TEXT DEFAULT (datetime('now')),
  task_succeeded INTEGER,               -- 1=yes, 0=no, NULL=unknown
  feedback TEXT
);

-- Vector embeddings for knowledge base semantic search
-- Uses sqlite-vec extension (vec0 virtual table)
-- 384 dimensions = fastembed BGESmallEN output size
CREATE VIRTUAL TABLE IF NOT EXISTS kb_embeddings USING vec0(
  entry_id TEXT PRIMARY KEY,
  embedding FLOAT[384]
);
