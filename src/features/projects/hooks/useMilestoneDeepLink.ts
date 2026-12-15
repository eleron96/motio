import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Milestone, Project } from '@/features/planner/types/planner';
import { useAuthStore } from '@/features/auth/store/authStore';
import type { ProjectsViewPreferences } from '@/features/projects/hooks/useProjectsViewPreferences';

interface UseMilestoneDeepLinkOptions {
  milestones: Milestone[];
  preferences: ProjectsViewPreferences;
  setSelectedMilestoneId: (milestoneId: string | null) => void;
}

/**
 * Deep link from elsewhere (e.g. the workload heatmap): /app/projects?milestone=<id>
 * opens the milestones view on that specific milestone. Waits for milestones to
 * load so the auto-select effect doesn't overwrite the choice, picks the matching
 * tab, and clears any owner-group filter that could hide it. The param is
 * consumed once.
 */
export const useMilestoneDeepLink = ({
  milestones,
  preferences,
  setSelectedMilestoneId,
}: UseMilestoneDeepLinkOptions) => {
  const { setMode, setMilestoneTab, setMilestoneOwnerGroupFilterIds } = preferences;
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkMilestoneAppliedRef = useRef(false);
  useEffect(() => {
    if (deepLinkMilestoneAppliedRef.current) return;
    const milestoneId = searchParams.get('milestone');
    if (!milestoneId) return;
    if (milestones.length === 0) return;
    deepLinkMilestoneAppliedRef.current = true;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('milestone');
      return next;
    }, { replace: true });
    const target = milestones.find((milestone) => milestone.id === milestoneId);
    if (!target) return;
    const todayKey = new Date().toISOString().slice(0, 10);
    setMode('milestones');
    setMilestoneTab(target.date >= todayKey ? 'active' : 'past');
    setMilestoneOwnerGroupFilterIds([]);
    setSelectedMilestoneId(target.id);
  }, [
    searchParams,
    milestones,
    setSearchParams,
    setMode,
    setMilestoneTab,
    setMilestoneOwnerGroupFilterIds,
    setSelectedMilestoneId,
  ]);
};

/**
 * Deep link from a notification about a followed project (the bell, or a push):
 * /app/projects?project=<id>[&ws=<workspace>] opens that project's card. A push
 * may point into another workspace, so the workspace is switched first and the
 * project is picked once its list has loaded. The params are consumed once; a
 * project that never shows up (deleted, access lost) just leaves the page as is.
 */
export const useProjectDeepLink = (
  projects: Project[],
  { setMode, setTab, setSelectedProjectId }: ProjectsViewPreferences,
) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentWorkspaceId = useAuthStore((state) => state.currentWorkspaceId);
  const workspaces = useAuthStore((state) => state.workspaces);
  const setCurrentWorkspaceId = useAuthStore((state) => state.setCurrentWorkspaceId);
  const projectId = searchParams.get('project');
  const workspaceId = searchParams.get('ws');

  useEffect(() => {
    if (!projectId) return;
    if (workspaceId && workspaceId !== currentWorkspaceId) {
      if (workspaces.some((workspace) => workspace.id === workspaceId)) setCurrentWorkspaceId(workspaceId);
      return;
    }
    const project = projects.find((candidate) => candidate.id === projectId);
    if (!project) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('project');
      next.delete('ws');
      return next;
    }, { replace: true });
    setMode('projects');
    setTab(project.archived ? 'archived' : 'active');
    setSelectedProjectId(project.id);
  }, [
    projectId,
    workspaceId,
    currentWorkspaceId,
    workspaces,
    projects,
    setCurrentWorkspaceId,
    setSearchParams,
    setMode,
    setTab,
    setSelectedProjectId,
  ]);
};
