export type SceneId = 'intro' | 'overview' | 'project' | 'contact';

export interface AppState {
  activeScene: SceneId;
  selectedProjectId: string | null;
  transitionProgress: number;
}

export const state: AppState = {
  activeScene: 'overview',
  selectedProjectId: null,
  transitionProgress: 0,
};

