import { describe, expect, it } from 'vitest';
import {
  filterMilestones,
  pickMilestoneFilterGroups,
} from '@/features/dashboard/lib/dashboardMilestoneFilter';
import { UNASSIGNED_FILTER_VALUE } from '@/features/dashboard/lib/dashboardUtils';
import type { DashboardFilterGroup, DashboardFilterRule } from '@/features/dashboard/types/dashboard';

const milestone = (id: string, projectId: string) => ({
  id, projectId, title: id, date: '2026-12-24', includeInWorkload: true,
});
const milestones = [milestone('m-north', 'north'), milestone('m-south', 'south'), milestone('m-loose', 'loose')];
const projects = [
  { id: 'north', name: 'North', ownerGroupId: 'design' },
  { id: 'south', name: 'South', ownerGroupId: 'field' },
  { id: 'loose', name: 'Loose', ownerGroupId: null },
];

const rule = (
  field: DashboardFilterRule['field'],
  value: string,
  operator: DashboardFilterRule['operator'] = 'eq',
): DashboardFilterRule => ({ id: `${field}-${value}`, field, operator, value });
const group = (match: DashboardFilterGroup['match'], ...rules: DashboardFilterRule[]): DashboardFilterGroup => ({
  id: 'g', match, rules,
});
const shown = (...groups: DashboardFilterGroup[]) => (
  filterMilestones(milestones, projects, groups).map((item) => item.id)
);

describe('milestones of a widget', () => {
  it('shows every milestone without filters', () => {
    expect(filterMilestones(milestones, projects, undefined)).toBe(milestones);
    expect(shown(group('or', rule('group', '')))).toEqual(['m-north', 'm-south', 'm-loose']);
  });

  it('keeps one team: the one that owns the project', () => {
    expect(shown(group('or', rule('group', 'design')))).toEqual(['m-north']);
  });

  it('keeps one project, several of either, or all but one', () => {
    expect(shown(group('or', rule('project', 'south')))).toEqual(['m-south']);
    expect(shown(group('or', rule('group', 'design'), rule('project', 'loose')))).toEqual(['m-north', 'm-loose']);
    expect(shown(group('and', rule('group', 'design', 'neq')))).toEqual(['m-south', 'm-loose']);
  });

  it('finds the milestones of projects without a team', () => {
    expect(shown(group('or', rule('group', UNASSIGNED_FILTER_VALUE)))).toEqual(['m-loose']);
  });

  it('ignores rules about people and statuses, which a milestone does not have', () => {
    const leftover = group('and', rule('assignee', 'anna'), rule('status', 'done'));
    expect(shown(leftover)).toEqual(['m-north', 'm-south', 'm-loose']);
    expect(pickMilestoneFilterGroups([leftover])).toEqual([]);
    expect(shown(group('and', rule('assignee', 'anna'), rule('group', 'field')))).toEqual(['m-south']);
  });
});
