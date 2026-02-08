-- Performance Indexes Migration
-- Adds composite indexes for hot query paths to improve
-- learning loop, knowledge base, and skill lookup performance.

-- Task patterns: pattern_hash + project_id lookups
CREATE INDEX IF NOT EXISTS idx_task_patterns_hash_project
  ON task_patterns(pattern_hash, project_id);

-- Auto rules: source_pattern + project_id + source_type lookups
CREATE INDEX IF NOT EXISTS idx_auto_rules_pattern_project_type
  ON auto_rules(source_pattern, project_id, source_type);

-- Auto skills: status + effectiveness_score for ordered queries
CREATE INDEX IF NOT EXISTS idx_auto_skills_status_score
  ON auto_skills(status, effectiveness_score DESC);

-- Skill applications: skill_id + task_id for join/lookup
CREATE INDEX IF NOT EXISTS idx_skill_applications_skill_task
  ON skill_applications(skill_id, task_id);

-- Knowledge base: project_id + content_type for filtered queries
CREATE INDEX IF NOT EXISTS idx_knowledge_base_project_type
  ON knowledge_base(project_id, content_type);

-- Knowledge base: agent_id for agent-specific lookups
CREATE INDEX IF NOT EXISTS idx_knowledge_base_agent
  ON knowledge_base(agent_id);

-- Knowledge base: task_id for task context lookups
CREATE INDEX IF NOT EXISTS idx_knowledge_base_task
  ON knowledge_base(task_id);
