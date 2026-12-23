/** Takes up to `limit` values out of the set, oldest first. */
export const takeFromSet = (source: Set<string>, limit: number) => {
  const values: string[] = [];
  for (const value of source) {
    values.push(value);
    source.delete(value);
    if (values.length >= limit) break;
  }
  return values;
};
