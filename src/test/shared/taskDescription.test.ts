import { describe, expect, it } from 'vitest';
import { sanitizeTaskDescription } from '@/shared/domain/taskDescription';

describe('taskDescription', () => {
  it('removes disallowed markup and keeps allowed tags', () => {
    const sanitized = sanitizeTaskDescription('<script>alert(1)</script><strong>ok</strong>');
    expect(sanitized).toContain('<strong>ok</strong>');
    expect(sanitized).not.toContain('<script>');
  });
});
