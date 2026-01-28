/**
 * Layout Component
 * Main layout with navigation sidebar
 */

import { Link, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  FolderOpen, 
  Settings, 
  Bot, 
  Workflow,
  LogOut,
  Menu,
  X,
  CheckSquare,
  Wifi,
  WifiOff
} from 'lucide-react';
import { useState } from 'react';
import { useAuthStore } from '../store/auth.store';
import { api } from '../lib/api';
import { useWebSocket } from '../hooks/useWebSocket';

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { logout } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { status: wsStatus } = useWebSocket({ autoConnect: true });

  const handleLogout = async () => {
    try {
      await api.logout();
      logout();
    } catch (error) {
      console.error('Logout error:', error);
      logout();
    }
  };

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/projects', label: 'Projects', icon: FolderOpen },
    { path: '/tasks', label: 'Tasks', icon: CheckSquare },
    { path: '/agents', label: 'Agents', icon: Bot },
    { path: '/workflows', label: 'Workflows', icon: Workflow },
    { path: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile menu button */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">OpenCode Bridge</h1>
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100"
        >
          {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <aside
          className={`
            fixed lg:static inset-y-0 left-0 z-40
            w-64 bg-white border-r border-gray-200
            transform transition-transform duration-300 ease-in-out
            ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
            lg:translate-x-0
            pt-16 lg:pt-0
          `}
        >
          <div className="h-full flex flex-col">
            {/* Logo */}
            <div className="hidden lg:flex items-center px-6 py-4 border-b border-gray-200">
              <h1 className="text-xl font-bold text-gray-900">OpenCode Bridge</h1>
            </div>

            {/* Navigation */}
            <nav className="flex-1 px-4 py-6 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path || 
                  (item.path !== '/dashboard' && location.pathname.startsWith(item.path));
                
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={`
                      flex items-center px-4 py-3 rounded-lg text-sm font-medium transition-colors
                      ${isActive
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                      }
                    `}
                  >
                    <Icon size={20} className="mr-3" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* WebSocket Status */}
            <div className="px-4 py-3 border-t border-gray-200">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-xs text-gray-600">Real-time</span>
                <div className="flex items-center space-x-2">
                  {wsStatus === 'connected' ? (
                    <>
                      <Wifi size={14} className="text-green-500" />
                      <span className="text-xs text-green-600 font-medium">Connected</span>
                    </>
                  ) : wsStatus === 'connecting' ? (
                    <>
                      <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse" />
                      <span className="text-xs text-yellow-600 font-medium">Connecting</span>
                    </>
                  ) : (
                    <>
                      <WifiOff size={14} className="text-gray-400" />
                      <span className="text-xs text-gray-500 font-medium">Disconnected</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Logout */}
            <div className="px-4 py-4 border-t border-gray-200">
              <button
                onClick={handleLogout}
                className="w-full flex items-center px-4 py-3 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900 transition-colors"
              >
                <LogOut size={20} className="mr-3" />
                Logout
              </button>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 lg:ml-0 min-h-screen">
          <div className="pt-16 lg:pt-0">
            {children}
          </div>
        </main>
      </div>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black bg-opacity-50 z-30"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}
