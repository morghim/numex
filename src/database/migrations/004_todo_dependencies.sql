-- Todo Dependencies table
-- Tracks which todos depend on other todos
CREATE TABLE IF NOT EXISTS todo_dependencies (
  id TEXT PRIMARY KEY,
  todo_id TEXT NOT NULL,
  depends_on_todo_id TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (todo_id) REFERENCES todos(id) ON DELETE CASCADE,
  FOREIGN KEY (depends_on_todo_id) REFERENCES todos(id) ON DELETE CASCADE,
  UNIQUE(todo_id, depends_on_todo_id)
);

-- Indexes for efficient dependency queries
CREATE INDEX IF NOT EXISTS idx_todo_dependencies_todo ON todo_dependencies(todo_id);
CREATE INDEX IF NOT EXISTS idx_todo_dependencies_depends_on ON todo_dependencies(depends_on_todo_id);

-- Prevent self-dependencies
CREATE TRIGGER IF NOT EXISTS prevent_self_dependency
  BEFORE INSERT ON todo_dependencies
  WHEN NEW.todo_id = NEW.depends_on_todo_id
BEGIN
  SELECT RAISE(ABORT, 'Todo cannot depend on itself');
END;
