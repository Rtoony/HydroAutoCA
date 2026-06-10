import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { api, authListeners, isAuthenticated as getAuthFlag } from "./lib/api";
import { useUiStore } from "./state/uiStore";
import { ProjectHub } from "./features/projects/components/ProjectHub";
import { WorkspaceShell } from "./features/layout/components/WorkspaceShell";
import {
  useCreateProjectMutation,
  useCreateSampleMutation,
  useCreateWellMutation,
  useProjectQuery,
  useProjectsQuery,
  useUpdateProjectMutation,
  useUpdateWellMutation,
} from "./features/projects/hooks/useProjects";

function useAuth() {
  const subscribe = useCallback((cb: () => void) => {
    authListeners.add(cb);
    return () => { authListeners.delete(cb); };
  }, []);
  return useSyncExternalStore(subscribe, () => getAuthFlag);
}

function LoginGate() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.message ?? "Login failed");
        setLoading(false);
        return;
      }
      const { token } = await res.json();
      document.cookie = `auth=${token}; path=/; SameSite=Lax; max-age=86400`;
      window.location.reload();
    } catch {
      setError("Could not reach login service");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-950 text-white">
      <div className="text-center">
        <h1 className="text-3xl font-bold">HydroAutoCA</h1>
        <p className="mt-2 text-slate-400">Sign in to access your projects</p>
      </div>
      <form onSubmit={handleSubmit} className="flex w-80 flex-col gap-4">
        <input
          type="text"
          placeholder="Username or email"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-hydro-500"
          autoFocus
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-hydro-500"
          required
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-hydro-600 px-6 py-3 font-medium text-white transition hover:bg-hydro-500 disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}

export default function App() {
  const authenticated = useAuth();
  const selectedProjectId = useUiStore((state) => state.selectedProjectId);
  const setSelectedProjectId = useUiStore((state) => state.setSelectedProjectId);
  const setActiveTab = useUiStore((state) => state.setActiveTab);

  // Probe session on mount to check auth state
  useEffect(() => {
    api.get("/session").catch(() => {});
  }, []);

  const projectsQuery = useProjectsQuery({ enabled: authenticated === true });
  const projectQuery = useProjectQuery(selectedProjectId, { enabled: authenticated === true });
  const createProjectMutation = useCreateProjectMutation();
  const updateProjectMutation = useUpdateProjectMutation(selectedProjectId ?? "");
  const createWellMutation = useCreateWellMutation(selectedProjectId ?? "");
  const updateWellMutation = useUpdateWellMutation(selectedProjectId ?? "");
  const createSampleMutation = useCreateSampleMutation(selectedProjectId ?? "");

  useEffect(() => {
    if (!selectedProjectId && projectsQuery.data?.length) {
      setActiveTab("overview");
    }
  }, [projectsQuery.data, selectedProjectId, setActiveTab]);

  if (authenticated === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 text-white">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-hydro-500 border-t-transparent"></div>
        <p className="animate-pulse text-slate-400">Verifying session...</p>
      </div>
    );
  }

  if (!authenticated) {
    return <LoginGate />;
  }

  if (!selectedProjectId) {
    return (
      <ProjectHub
        projects={projectsQuery.data ?? []}
        isLoading={projectsQuery.isLoading}
        onOpenProject={setSelectedProjectId}
        onCreateProject={async (payload) => {
          const project = await createProjectMutation.mutateAsync(payload);
          setSelectedProjectId(project.id);
        }}
      />
    );
  }

  if (projectQuery.isLoading || !projectQuery.data) {
    return <div className="flex min-h-screen items-center justify-center text-slate-400">Loading project...</div>;
  }

  return (
    <WorkspaceShell
      project={projectQuery.data}
      onBack={() => setSelectedProjectId(null)}
      onSaveProjectInfo={async (payload) => {
        await updateProjectMutation.mutateAsync(payload);
      }}
      onCreateWell={async (payload) => {
        await createWellMutation.mutateAsync(payload);
      }}
      onUpdateWell={async (wellId, payload) => {
        await updateWellMutation.mutateAsync({ wellId, payload });
      }}
      onAddSample={async (wellId, payload) => {
        await createSampleMutation.mutateAsync({ wellId, payload });
      }}
      isSaving={
        createProjectMutation.isPending ||
        updateProjectMutation.isPending ||
        createWellMutation.isPending ||
        updateWellMutation.isPending ||
        createSampleMutation.isPending
      }
    />
  );
}
