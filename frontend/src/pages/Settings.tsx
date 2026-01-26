/**
 * Settings Page
 * Improved with new components and hooks
 */

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Layout } from '../components/Layout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS, STATUS_COLORS } from '../lib/constants';
import { Save } from 'lucide-react';
import { getErrorMessage } from '../lib/utils';
import type { Settings } from '../types/api';

export function Settings() {
  const queryClient = useQueryClient();
  const [showSuccess, setShowSuccess] = useState(false);
  const [formData, setFormData] = useState<Settings>({
    workspace: { path: '' },
    api: { port: 3001 },
    temporal: { address: '', namespace: 'default' },
  });

  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: QUERY_KEYS.SETTINGS,
    queryFn: () => apiClient.getSettings(),
  });

  const { data: health, isLoading: healthLoading } = useQuery({
    queryKey: QUERY_KEYS.HEALTH,
    queryFn: () => apiClient.getHealth(),
    refetchInterval: 30000,
  });

  const updateMutation = useMutation({
    mutationFn: (data: Settings) => apiClient.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.SETTINGS });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    },
  });

  // Update form data when settings load
  useEffect(() => {
    if (settings?.settings) {
      setFormData(settings.settings);
    }
  }, [settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(formData);
  };

  if (settingsLoading) {
    return (
      <Layout>
        <div className="p-6 lg:p-8">
          <LoadingSpinner size="lg" text="Loading settings..." />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
          <p className="mt-2 text-gray-600">Configure application settings</p>
        </div>

        {showSuccess && (
          <Alert variant="success" className="mb-6" onClose={() => setShowSuccess(false)}>
            Settings saved successfully
          </Alert>
        )}

        {updateMutation.error && (
          <Alert variant="error" className="mb-6">
            {getErrorMessage(updateMutation.error)}
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Settings Form */}
          <div className="lg:col-span-2">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Workspace Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Workspace</h2>
                <div className="space-y-4">
                  <Input
                    label="Workspace Path"
                    value={formData.workspace?.path || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        workspace: { ...formData.workspace, path: e.target.value },
                      })
                    }
                    helperText="Path to the workspace directory"
                  />
                </div>
              </div>

              {/* API Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">API</h2>
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="API Port"
                    type="number"
                    value={formData.api?.port || 3001}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        api: { ...formData.api, port: parseInt(e.target.value, 10) },
                      })
                    }
                  />
                </div>
              </div>

              {/* Temporal Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Temporal</h2>
                <div className="space-y-4">
                  <Input
                    label="Temporal Address"
                    value={formData.temporal?.address || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        temporal: { 
                          ...formData.temporal, 
                          address: e.target.value,
                          namespace: formData.temporal?.namespace || 'default',
                        },
                      })
                    }
                    helperText="Temporal server address (e.g., localhost:7233)"
                  />
                  <Input
                    label="Namespace"
                    value={formData.temporal?.namespace || 'default'}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        temporal: { 
                          ...formData.temporal, 
                          namespace: e.target.value,
                          address: formData.temporal?.address || '',
                        },
                      })
                    }
                  />
                </div>
              </div>

              <div className="flex items-center justify-end">
                <Button
                  type="submit"
                  isLoading={updateMutation.isPending}
                  disabled={updateMutation.isPending}
                >
                  <Save size={16} className="mr-2" />
                  Save Settings
                </Button>
              </div>
            </form>
          </div>

          {/* System Health */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 sticky top-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">System Health</h2>
              {healthLoading ? (
                <LoadingSpinner size="sm" text="Loading..." />
              ) : health?.health ? (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-gray-600">Status</span>
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${
                          STATUS_COLORS[health.health.status as keyof typeof STATUS_COLORS] ||
                          STATUS_COLORS.ok
                        }`}
                      >
                        {health.health.status}
                      </span>
                    </div>
                  </div>
                  {health.health.system && (
                    <>
                      <div>
                        <p className="text-sm text-gray-600 mb-1">Uptime</p>
                        <p className="text-sm font-medium text-gray-900">
                          {Math.floor(health.health.system.uptime / 3600)}h{' '}
                          {Math.floor((health.health.system.uptime % 3600) / 60)}m
                        </p>
                      </div>
                      {health.health.system.memory && (
                        <div>
                          <p className="text-sm text-gray-600 mb-1">Memory Usage</p>
                          <p className="text-sm font-medium text-gray-900">
                            {health.health.system.memory.used}MB / {health.health.system.memory.total}MB
                          </p>
                          <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-primary-600 h-2 rounded-full transition-all"
                              style={{
                                width: `${
                                  (health.health.system.memory.used /
                                    health.health.system.memory.total) *
                                  100
                                }%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <p className="text-gray-500 text-sm">Unable to load health data</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
