-- Add GitHub Project Number and Owner fields
-- Migration: 009_add_project_number_owner.sql
-- Adds github_project_number and github_project_owner to projects table

ALTER TABLE projects ADD COLUMN github_project_number INTEGER;
ALTER TABLE projects ADD COLUMN github_project_owner TEXT;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_projects_github_project_number ON projects(github_project_number);
CREATE INDEX IF NOT EXISTS idx_projects_github_project_owner ON projects(github_project_owner);
