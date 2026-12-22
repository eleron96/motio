import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Anyone who can reach a Vite dev server can run code on the computer it runs
// on (GHSA-p4f5-76q4-ffq7, no fix for Vite 5). So it must stay on this computer.
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
const devScript = (path: string) => (JSON.parse(read(path)) as { scripts: { dev: string } }).scripts.dev;

describe('the dev server is not reachable from the network', () => {
  it('listens on localhost by default', () => {
    expect(read('vite.config.ts').match(/\bhost:.*/g)).toEqual(['host: "localhost",']);
    expect(devScript('package.json')).not.toContain('--host');
  });

  it('is published on 127.0.0.1 only by the local compose stack, like its other ports', () => {
    // The database and Keycloak there have default passwords.
    const published = read('infra/docker-compose.yml').match(/^ +- "?[\d.:]+:\d+"?$/gm)?.map((line) => line.trim());
    expect(published).toEqual([
      '- "127.0.0.1:54322:5432"',
      '- "127.0.0.1:8081:8080"',
      '- "127.0.0.1:8080:8080"',
      '- "127.0.0.1:5173:4180"',
    ]);
  });

  it('is not opened by the docs site', () => {
    expect(devScript('docs-site/package.json')).not.toContain('--host');
    expect(read('docs-site/.vitepress/config.mts')).not.toMatch(/\bhost\s*:/);
  });
});
