import { Project, Well, ProjectInfo } from '../types';
import { INITIAL_WELLS, INITIAL_PROJECT_INFO } from '../constants';

const STORAGE_KEY = 'hydroauto_projects_v1';

// --- Database Simulation ---

export const getProjects = (): Project[] => {
  const data = localStorage.getItem(STORAGE_KEY);
  if (!data) {
    // Initialize with the Demo Project if empty
    const demoProject: Project = {
      id: 'demo-srjc-001',
      lastModified: Date.now(),
      info: INITIAL_PROJECT_INFO,
      wells: INITIAL_WELLS
    };
    saveProjects([demoProject]);
    return [demoProject];
  }
  return JSON.parse(data);
};

export const saveProject = (project: Project): void => {
  const projects = getProjects();
  const index = projects.findIndex(p => p.id === project.id);
  
  if (index >= 0) {
    projects[index] = { ...project, lastModified: Date.now() };
  } else {
    projects.push({ ...project, lastModified: Date.now() });
  }
  
  saveProjects(projects);
};

export const deleteProject = (projectId: string): Project[] => {
  const projects = getProjects().filter(p => p.id !== projectId);
  saveProjects(projects);
  return projects;
};

// Robust ID generator that works in non-secure contexts
const generateId = () => {
    try {
        // Check if crypto and randomUUID are available (secure context)
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return crypto.randomUUID();
        }
    } catch (e) {
        // If randomUUID fails (e.g. access denied), fall through to fallback
        console.warn("crypto.randomUUID failed, using fallback", e);
    }
    // Fallback for environments where crypto is unavailable or fails
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
};

export const createNewProject = (name: string, number: string): Project => {
  const newProject: Project = {
    id: generateId(),
    lastModified: Date.now(),
    info: {
      ...INITIAL_PROJECT_INFO,
      projectName: name,
      jobNumber: number,
      date: new Date().toLocaleDateString('en-US', {month:'short', year:'numeric'}).toUpperCase(),
      sheet1Title: "POTENTIOMETRIC SURFACE MAP",
      sheet2Title: "ISO-CONCENTRATION MAP",
      sheet3Title: "HYDROGRAPH EXHIBIT",
      drawnBy: "",
      checkedBy: ""
    },
    wells: []
  };
  saveProject(newProject);
  return newProject;
};

// Internal Helper
const saveProjects = (projects: Project[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
};