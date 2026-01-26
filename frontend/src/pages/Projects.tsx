/**
 * Projects Page
 * Improved with better components and error handling
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Layout } from '../components/Layout';
import { useProjects } from '../hooks/useProjects';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Alert } from '../components/ui/Alert';
import { Plus, FolderOpen, Settings, Trash2, ExternalLink } from 'lucide-react';
import { getErrorMessage } from '../lib/utils';
import type { CreateProjectRequest } from '../types/api';

const projectSchema = z.object({
  workspacePath: z.string().min(1, 'Workspace path is required'),
  name: z.string().optional(),
  githubRepo: z.string().optional(),
  description: z.string().optional(),
});

type ProjectFormData = z.infer<typeof projectSchema>;

export function Projects() {
  const { projects, isLoading, createProject, deleteProject, isCreating, createError } = useProjects();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ProjectFormData>({
    resolver: zodResolver(projectSchema),
  });

  const onSubmit = async (data: ProjectFormData) => {
    try {
      await createProject(data as CreateProjectRequest);
      reset();
      setShowCreateModal(false);
    } catch (error) {
      console.error('Create project error:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this project?')) return;
    
    try {
      setDeletingId(id);
      await deleteProject({ id });
    } catch (error) {
      console.error('Delete project error:', error);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Projects</h1>
            <p className="mt-2 text-gray-600">Initialize and manage your projects</p>
          </div>
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus size={20} className="mr-2" />
            New Project
          </Button>
        </div>

        {createError && (
          <Alert variant="error" className="mb-6" onClose={() => {}}>
            {getErrorMessage(createError)}
          </Alert>
        )}

        {isLoading ? (
          <LoadingSpinner size="lg" text="Loading projects..." />
        ) : projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project) => (
              <div
                key={project.id}
                className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center flex-1">
                    <FolderOpen className="w-8 h-8 text-primary-600 mr-3 flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-semibold text-gray-900 truncate">
                        {project.name || project.id}
                      </h3>
                      {project.githubRepo && (
                        <a
                          href={`https://github.com/${project.githubRepo}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-primary-600 hover:text-primary-700 flex items-center mt-1"
                        >
                          {project.githubRepo}
                          <ExternalLink size={14} className="ml-1" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {project.description && (
                  <p className="text-sm text-gray-600 mb-4 line-clamp-2">
                    {project.description}
                  </p>
                )}

                <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                  <span className="text-xs text-gray-500 font-mono truncate flex-1 mr-2">
                    {project.workspacePath}
                  </span>
                  <div className="flex items-center space-x-2 flex-shrink-0">
                    <button
                      className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
                      title="Settings"
                    >
                      <Settings size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(project.id)}
                      disabled={deletingId === project.id}
                      className="p-2 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
            <FolderOpen className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No projects yet</h3>
            <p className="text-gray-600 mb-6">Get started by creating your first project</p>
            <Button onClick={() => setShowCreateModal(true)}>Create Project</Button>
          </div>
        )}

        <Modal
          isOpen={showCreateModal}
          onClose={() => {
            setShowCreateModal(false);
            reset();
          }}
          title="Create New Project"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setShowCreateModal(false);
                  reset();
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmit(onSubmit)}
                isLoading={isCreating}
                disabled={isCreating}
              >
                Create Project
              </Button>
            </>
          }
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="Workspace Path *"
              placeholder="/workspace/numrh-development"
              error={errors.workspacePath?.message}
              helperText="Path to the workspace directory. Can be /workspace or a subdirectory like /workspace/project-name"
              {...register('workspacePath')}
            />

            <Input
              label="Project Name"
              placeholder="My Project"
              error={errors.name?.message}
              helperText="Optional: Display name for the project"
              {...register('name')}
            />

            <Input
              label="GitHub Repository"
              placeholder="owner/repo"
              error={errors.githubRepo?.message}
              helperText="Optional: GitHub repository (e.g., owner/repo)"
              {...register('githubRepo')}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                placeholder="Project description..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                {...register('description')}
              />
            </div>
          </form>
        </Modal>
      </div>
    </Layout>
  );
}
