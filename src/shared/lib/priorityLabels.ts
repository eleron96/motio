import { t } from '@lingui/macro';
import type { TaskPriority } from '@/features/planner/types/planner';

/** The priority of a task in words: "High", or "None" when it is not set. */
export const formatPriorityLabel = (priority: TaskPriority | null) => {
  switch (priority) {
    case 'low':
      return t`Low`;
    case 'medium':
      return t`Medium`;
    case 'high':
      return t`High`;
    default:
      return t`None`;
  }
};
