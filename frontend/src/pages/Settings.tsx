/**
 * Settings Page
 * Application configuration and settings
 */

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Layout } from '../components/Layout';
import { api } from '../lib/api';
import { Save, RefreshCw, CheckCircle } from 'lucide-react';

export function Settings() {
  const queryClient = useQueryClient();
  const [showSuccess, setShowSuccess] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.getSettings(),
  });

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => api.getHealth(),
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) => api.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    },
  });

  const [formData, setFormData] = useState({
    workspace: {
      path: '',
      snapshotsDir: '',
    },
    server: {
      port: 8081,
      apiPort: 3001,
    },
    github: {
      shareUrl: '',
    },
    opencode: {
      host: '',
      port: 4096,
    },
    agent: {
      cmd: '',
    },
  });

  // Update form data when settings load
  useState(() => {
    if (settings?.settings) {
      setFormData(settings.settings);
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(formData);
  };

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
          <p className="mt-2 text-gray-600">Configure application settings</p>
        </div>

        {showSuccess && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4 flex items-center">
            <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
            <span className="text-green-800">Settings saved successfully</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Settings Form */}
          <div className="lg:col-span-2">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Workspace Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Workspace</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Workspace Path
                    </label>
                    <input
                      type="text"
                      value={formData.workspace.path}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          workspace: { ...formData.workspace, path: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Snapshots Directory
                    </label>
                    <input
                      type="text"
                      value={formData.workspace.snapshotsDir}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          workspace: { ...formData.workspace, snapshotsDir: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {/* Server Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Server</h2>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Port</label>
                    <input
                      type="number"
                      value={formData.server.port}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          server: { ...formData.server, port: parseInt(e.target.value, 10) },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">API Port</label>
                    <input
                      type="number"
                      value={formData.server.apiPort}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          server: { ...formData.server, apiPort: parseInt(e.target.value, 10) },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {/* GitHub Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">GitHub</h2>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Share URL
                  </label>
                  <input
                    type="text"
                    value={formData.github.shareUrl}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        github: { ...formData.github, shareUrl: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              </div>

              {/* OpenCode Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">OpenCode</h2>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Host</label>
                    <input
                      type="text"
                      value={formData.opencode.host}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          opencode: { ...formData.opencode, host: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Port</label>
                    <input
                      type="number"
                      value={formData.opencode.port}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          opencode: { ...formData.opencode, port: parseInt(e.target.value, 10) },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {/* Agent Settings */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Agent</h2>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Agent Command
                  </label>
                  <input
                    type="text"
                    value={formData.agent.cmd}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, cmd: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50"
                >
                  {updateMutation.isPending ? (
                    <>
                      <RefreshCw size={16} className="mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save size={16} className="mr-2" />
                      Save Settings
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* System Health */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 sticky top-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">System Health</h2>
              {health?.health ? (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-gray-600">Status</span>
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${
                          health.health.status === 'ok'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-yellow-100 text-yellow-800'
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
                      <div>
                        <p className="text-sm text-gray-600 mb-1">Memory Usage</p>
                        <p className="text-sm font-medium text-gray-900">
                          {health.health.system.memory?.used}MB / {health.health.system.memory?.total}MB
                        </p>
                        <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-primary-600 h-2 rounded-full"
                            style={{
                              width: `${
                                (health.health.system.memory?.used /
                                  health.health.system.memory?.total) *
                                100
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600 mb-1">Node Version</p>
                        <p className="text-sm font-medium text-gray-900">
                          {health.health.system.nodeVersion}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-gray-500 text-sm">Loading health data...</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
