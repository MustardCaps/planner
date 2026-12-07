import { create } from 'zustand';

export type ProjectsFilter = 'mine' | 'all';

interface UiState {
  projectsFilter: ProjectsFilter;
  setProjectsFilter: (filter: ProjectsFilter) => void;
}

/** UI-only state. Server data never lives here. */
export const useUiStore = create<UiState>((set) => ({
  projectsFilter: 'all',
  setProjectsFilter: (projectsFilter) => set({ projectsFilter }),
}));
