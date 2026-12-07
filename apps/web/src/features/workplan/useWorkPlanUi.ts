import { create } from 'zustand';

export type GroupBy = 'workstream' | 'owner' | 'milestone' | 'none';
export type Zoom = 'day' | 'week' | 'month';
export type Density = 'compact' | 'full';

export interface Filters {
  owner: string;
  status: string;
  priority: string;
  workstream: string;
  warningsOnly: boolean;
}
export const NO_FILTERS: Filters = {
  owner: '',
  status: '',
  priority: '',
  workstream: '',
  warningsOnly: false,
};

interface WorkPlanUi {
  groupBy: GroupBy;
  zoom: Zoom;
  density: Density;
  filters: Filters;
  /** Keys of collapsed groups. */
  collapsed: string[];
  selectedTaskId: string | null;
  setGroupBy: (groupBy: GroupBy) => void;
  setZoom: (zoom: Zoom) => void;
  setDensity: (density: Density) => void;
  setFilters: (patch: Partial<Filters>) => void;
  toggleGroup: (key: string) => void;
  collapseAll: (keys: string[]) => void;
  expandAll: () => void;
  select: (taskId: string | null) => void;
}

/** Work Plan view settings. UI-only: none of this is saved with the project. */
export const useWorkPlanUi = create<WorkPlanUi>((set) => ({
  groupBy: 'workstream',
  zoom: 'week',
  density: 'full',
  filters: NO_FILTERS,
  collapsed: [],
  selectedTaskId: null,
  setGroupBy: (groupBy) => set({ groupBy, collapsed: [] }),
  setZoom: (zoom) => set({ zoom }),
  setDensity: (density) => set({ density }),
  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  toggleGroup: (key) =>
    set((s) => ({
      collapsed: s.collapsed.includes(key)
        ? s.collapsed.filter((k) => k !== key)
        : [...s.collapsed, key],
    })),
  collapseAll: (collapsed) => set({ collapsed }),
  expandAll: () => set({ collapsed: [] }),
  select: (selectedTaskId) => set({ selectedTaskId }),
}));
