export interface Project {
  id: string;
  title: string;
  description: string;
  modelUrl?: string;
  mediaUrl?: string;
  caseUrl?: string;
  placeholder: boolean;
}

// Real cases have not been supplied yet.
export const projects: Project[] = [];

