export interface DesignPreset {
  id: string;
  name: string;
  industry: string;
  style: string;
  mood: string;
  complexity: string;
  colors: { primary: string; secondary: string };
  description: string;
}

export const PRESETS: DesignPreset[] = [
  {
    id: 'saas-modern',
    name: 'Modern SaaS',
    industry: 'SaaS',
    style: 'minimalist',
    mood: 'professional',
    complexity: 'icon+text',
    colors: { primary: '#2563eb', secondary: '#f8fafc' },
    description: 'Clean, modern design for SaaS products',
  },
  {
    id: 'fintech-trust',
    name: 'Fintech Trust',
    industry: 'fintech',
    style: 'corporate',
    mood: 'trustworthy',
    complexity: 'icon+text',
    colors: { primary: '#0f766e', secondary: '#f0fdfa' },
    description: 'Trust-inspiring design for financial services',
  },
  {
    id: 'ecommerce-vibrant',
    name: 'E-commerce Vibrant',
    industry: 'e-commerce',
    style: 'bold',
    mood: 'energetic',
    complexity: 'wordmark',
    colors: { primary: '#dc2626', secondary: '#fef2f2' },
    description: 'Eye-catching design for online stores',
  },
  {
    id: 'health-calm',
    name: 'Health & Wellness',
    industry: 'health',
    style: 'organic',
    mood: 'calming',
    complexity: 'icon+text',
    colors: { primary: '#16a34a', secondary: '#f0fdf4' },
    description: 'Soothing design for health and wellness',
  },
  {
    id: 'education-friendly',
    name: 'Education Friendly',
    industry: 'education',
    style: 'playful',
    mood: 'friendly',
    complexity: 'icon+text',
    colors: { primary: '#9333ea', secondary: '#faf5ff' },
    description: 'Approachable design for educational platforms',
  },
  {
    id: 'dev-tools',
    name: 'Developer Tools',
    industry: 'technology',
    style: 'geometric',
    mood: 'technical',
    complexity: 'monogram',
    colors: { primary: '#f97316', secondary: '#1e293b' },
    description: 'Technical aesthetic for developer tools',
  },
  {
    id: 'startup-bold',
    name: 'Startup Bold',
    industry: 'technology',
    style: 'bold',
    mood: 'innovative',
    complexity: 'wordmark',
    colors: { primary: '#ec4899', secondary: '#fdf2f8' },
    description: 'Bold, innovative startup branding',
  },
  {
    id: 'enterprise-classic',
    name: 'Enterprise Classic',
    industry: 'enterprise',
    style: 'corporate',
    mood: 'professional',
    complexity: 'icon+text',
    colors: { primary: '#1e40af', secondary: '#eff6ff' },
    description: 'Classic, professional enterprise design',
  },
];

export function getPreset(id: string): DesignPreset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function listPresets(): DesignPreset[] {
  return PRESETS;
}

export function findPresetsByIndustry(industry: string): DesignPreset[] {
  const needle = industry.toLowerCase();
  return PRESETS.filter((p) => p.industry.toLowerCase().includes(needle));
}

export function presetToCreateInput(
  preset: DesignPreset,
  text?: string,
): Record<string, unknown> {
  return {
    type: 'logo' as const,
    use_ai: true,
    text,
    style: preset.style,
    industry: preset.industry,
    mood: preset.mood,
    complexity: preset.complexity,
    primary_color: preset.colors.primary,
    secondary_color: preset.colors.secondary,
  };
}
