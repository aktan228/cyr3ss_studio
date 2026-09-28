export interface Project {
  id: string; title: string; category: string; description: string;
  color: string; position: [number, number, number]; radius: number;
  number: string; placeholder: boolean; caseUrl?: string;
}
export const projects: Project[] = [
  { id: 'signal', title: 'Signal', category: 'AI / Exploration 01', description: 'An imagined workspace where scattered information becomes a clear next step.', color: '#397bff', position: [-3.9, -.9, -.5], radius: 1.05, number: '01', placeholder: true },
  { id: 'form', title: 'Form', category: 'Digital products / Exploration 02', description: 'A study in making complex digital experiences feel instinctive. Less friction. More possibility.', color: '#a3c6e4', position: [3.8, 1.7, -1.4], radius: 1.25, number: '02', placeholder: true },
  { id: 'flow', title: 'Flow', category: 'Automation / Exploration 03', description: 'A concept for connected workflows that turn repetitive tasks into time for meaningful work.', color: '#666cff', position: [2.1, -1.9, 1], radius: .86, number: '03', placeholder: true },
];

