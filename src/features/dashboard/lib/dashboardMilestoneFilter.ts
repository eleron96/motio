import { matchesFilterGroups } from '@/features/dashboard/lib/dashboardUtils';
import type {
  DashboardFilterField,
  DashboardFilterGroup,
  DashboardMilestone,
  DashboardProjectOption,
} from '@/features/dashboard/types/dashboard';

// A milestone has no assignee and no status of its own: it can be narrowed by
// its project and by the team that owns the project, as on the projects page.
export const MILESTONE_FILTER_FIELDS: readonly DashboardFilterField[] = ['group', 'project'];

/**
 * The rules that mean something for milestones. The rest are left over from a
 * widget that was a chart a moment ago; a group made only of those goes too.
 */
export const pickMilestoneFilterGroups = (groups: DashboardFilterGroup[]): DashboardFilterGroup[] => (
  groups
    .map((group) => ({
      ...group,
      rules: group.rules.filter((rule) => MILESTONE_FILTER_FIELDS.includes(rule.field)),
    }))
    .filter((group, index) => group.rules.length > 0 || groups[index].rules.length === 0)
);

/** The milestones a widget shows; "group" in a rule is the team that owns the project. */
export const filterMilestones = (
  milestones: DashboardMilestone[],
  projects: DashboardProjectOption[],
  filterGroups: DashboardFilterGroup[] | undefined,
): DashboardMilestone[] => {
  const groups = pickMilestoneFilterGroups(filterGroups ?? []);
  if (groups.length === 0) return milestones;
  const ownerGroupByProjectId = new Map(
    projects.map((project) => [project.id, project.ownerGroupId ?? null]),
  );
  return milestones.filter((milestone) => matchesFilterGroups({
    project_id: milestone.projectId,
    group_id: ownerGroupByProjectId.get(milestone.projectId) ?? null,
    assignee_id: null,
    status_id: '',
  }, groups));
};
