# Developer Guide / دليل المطور
# Quick Reference for the Redesigned UI & API

## 🚀 Quick Start / البدء السريع

### Using UI Components / استخدام مكونات الواجهة

```tsx
import { Button, Input, Modal, Alert, LoadingSpinner } from '../components/ui';

// Button with variants
<Button variant="primary" size="md" isLoading={loading}>
  Submit
</Button>

// Input with validation
<Input
  label="Username"
  type="text"
  error={errors.username?.message}
  helperText="Enter your username"
  {...register('username')}
/>

// Modal
<Modal
  isOpen={isOpen}
  onClose={() => setIsOpen(false)}
  title="Modal Title"
  footer={<Button onClick={handleSubmit}>Save</Button>}
>
  Modal content
</Modal>

// Alert
<Alert variant="error" onClose={() => setError(null)}>
  Error message
</Alert>

// Loading Spinner
<LoadingSpinner size="lg" text="Loading..." />
```

### Using Custom Hooks / استخدام الـ Hooks المخصصة

```tsx
import { useAuth, useProjects, useAgents, useWorkflows } from '../hooks';

// Authentication
const { user, login, logout, isAuthenticated, isLoading } = useAuth();

// Projects
const {
  projects,
  createProject,
  deleteProject,
  isLoading,
  error
} = useProjects();

// Agents
const {
  agents,
  stopAgent,
  isLoading,
  error
} = useAgents();

// Workflows
const {
  workflows,
  terminateWorkflow,
  isLoading,
  error
} = useWorkflows();
```

### Using API Client / استخدام عميل API

```tsx
import { apiClient } from '../lib/api-client';

// All methods are fully typed
const projects = await apiClient.getProjects();
const project = await apiClient.createProject({
  workspacePath: '/workspace',
  name: 'My Project'
});
const agent = await apiClient.getAgent('agent-id');
```

## 📚 Component API Reference / مرجع مكونات API

### Button
```tsx
<Button
  variant="primary" | "secondary" | "danger" | "ghost"
  size="sm" | "md" | "lg"
  isLoading={boolean}
  disabled={boolean}
  onClick={() => {}}
>
  Button Text
</Button>
```

### Input
```tsx
<Input
  label="Label"
  type="text" | "password" | "email" | "number"
  error="Error message"
  helperText="Helper text"
  placeholder="Placeholder"
  {...register('fieldName')}
/>
```

### Modal
```tsx
<Modal
  isOpen={boolean}
  onClose={() => {}}
  title="Modal Title"
  size="sm" | "md" | "lg" | "xl"
  closeOnOverlayClick={boolean}
  footer={<div>Footer content</div>}
>
  Modal content
</Modal>
```

### Alert
```tsx
<Alert
  variant="success" | "error" | "warning" | "info"
  title="Alert Title"
  onClose={() => {}}
>
  Alert message
</Alert>
```

## 🔧 Constants / الثوابت

```tsx
import { ROUTES, QUERY_KEYS, STATUS_COLORS, REFETCH_INTERVALS } from '../lib/constants';

// Routes
ROUTES.LOGIN
ROUTES.DASHBOARD
ROUTES.PROJECTS
// etc.

// Query Keys
QUERY_KEYS.PROJECTS
QUERY_KEYS.AGENTS
// etc.

// Status Colors
STATUS_COLORS.running
STATUS_COLORS.stopped
// etc.
```

## 🛠️ Utilities / الأدوات

```tsx
import { cn, getErrorMessage, formatRelativeTime, truncate } from '../lib/utils';

// Merge Tailwind classes
cn('class1', 'class2', condition && 'class3')

// Get error message
const errorMsg = getErrorMessage(error);

// Format relative time
const time = formatRelativeTime(date);

// Truncate text
const short = truncate(longText, 50);
```

## 🎨 Styling / التنسيق

All components use Tailwind CSS with the primary color palette:
- `primary-50` through `primary-900`
- Consistent spacing and sizing
- Responsive design built-in

## 📝 Best Practices / أفضل الممارسات

1. **Always use shared components** instead of creating custom ones
2. **Use custom hooks** instead of direct API calls
3. **Handle errors** using Alert component
4. **Show loading states** using LoadingSpinner
5. **Use TypeScript types** from `types/api.ts`
6. **Follow the existing patterns** in refactored pages

## 🐛 Error Handling / معالجة الأخطاء

```tsx
import { Alert } from '../components/ui';
import { getErrorMessage } from '../lib/utils';

// In component
{error && (
  <Alert variant="error">
    {getErrorMessage(error)}
  </Alert>
)}
```

## 🔄 Migration from Old Code / الترحيل من الكود القديم

### Old API Usage
```tsx
// ❌ Old
import { api } from '../lib/api';
const { data } = useQuery({
  queryKey: ['projects'],
  queryFn: () => api.getProjects(),
});
```

### New API Usage
```tsx
// ✅ New
import { useProjects } from '../hooks';
const { projects, isLoading } = useProjects();
```

### Old Components
```tsx
// ❌ Old
<button className="px-4 py-2 bg-blue-600">Submit</button>
```

### New Components
```tsx
// ✅ New
<Button variant="primary">Submit</Button>
```

## 📖 More Information / مزيد من المعلومات

See:
- `UI_API_REDESIGN_SUMMARY.md` - Detailed redesign summary
- `UI_API_REDESIGN_COMPLETE.md` - Complete feature list
- `REDESIGN_COMPLETE.md` - Final summary
