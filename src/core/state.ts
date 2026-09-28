export type SceneId = 'intro' | 'overview' | 'project' | 'contact';
export const state = {
  activeScene: 'overview' as SceneId,
  selectedProjectId: null as string | null,
  transitionProgress: 0,
  progress: 0,
  chapter: 0,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
};

