import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// infra/supabase/nginx.conf, the gateway in front of the Supabase services. Links
// that go through it carry keys in the query string, so its logs must not hold one.
const conf = readFileSync(join(process.cwd(), 'infra/supabase/nginx.conf'), 'utf8')
  .replace(/^\s*#.*$/gm, '');

const locationBlock = (path: string): string[] => {
  const start = conf.search(new RegExp(`^\\s*location ${path.replace(/[/.]/g, '\\$&')} \\{`, 'm'));
  expect(start, path).toBeGreaterThanOrEqual(0);
  let depth = 0;
  let end = conf.indexOf('{', start);
  do {
    if (conf[end] === '{') depth += 1;
    if (conf[end] === '}') depth -= 1;
    end += 1;
  } while (depth > 0);
  return conf.slice(conf.indexOf('{', start) + 1, end - 1).split('\n').map((line) => line.trim()).filter(Boolean);
};

describe('gateway access log', () => {
  it('uses its own format everywhere', () => {
    const accessLogs = conf.match(/^\s*access_log .*$/gm)?.map((line) => line.trim());
    expect(accessLogs).toEqual(['access_log /var/log/nginx/access.log gateway;']);
    expect(conf.indexOf('log_format gateway')).toBeLessThan(conf.indexOf('access_log '));
  });

  // Every variable is listed on purpose: $request, $request_uri, $args and
  // $http_referer hold query strings, $uri changes on internal redirects.
  it('records only variables without a query string', () => {
    const format = conf.match(/log_format gateway ([^;]+);/)?.[1] ?? '';
    expect(format.match(/\$\w+/g)).toEqual([
      '$time_iso8601', '$remote_addr', '$request_method', '$logged_path', '$server_protocol',
      '$status', '$body_bytes_sent', '$request_time', '$upstream_response_time',
    ]);
  });

  it.each([
    ['/functions/v1/task-media/1f0c?token=abc', '/functions/v1/task-media/1f0c'],
    ['/storage/v1/object/sign/task-media/a/b.webp?token=abc', '/storage/v1/object/sign/task-media/a/b.webp'],
    ['/realtime/v1/websocket?apikey=abc&vsn=1.0.0', '/realtime/v1/websocket'],
    ['/auth/v1/callback?code=abc&state=def', '/auth/v1/callback'],
    ['/auth/v1/verify?token=abc?token=def', '/auth/v1/verify'],
    ['/rest/v1/tasks', '/rest/v1/tasks'],
    ['?token=abc', ''],
    ['', ''],
  ])('logs %j as %j', (requestUri, logged) => {
    const map = conf.match(/map \$request_uri \$logged_path \{([^}]+)\}/)?.[1] ?? '';
    const [, pattern, group] = map.match(/"~([^"]+)" \$(\w+);/) ?? [];
    expect(requestUri.match(new RegExp(pattern))?.groups?.[group]).toBe(logged);
  });
});

describe('gateway: pictures of tasks', () => {
  const taskMedia = () => locationBlock('/functions/v1/task-media');

  // nginx writes the whole request line into the error log and it cannot be told
  // otherwise, so refused and failed requests for a picture stay out of it.
  it('keeps failed requests out of the error log', () => {
    expect(taskMedia()).toContain('error_log /dev/stderr crit;');
  });

  it('passes the function name on to the upstream', () => {
    expect(taskMedia()).toContain('proxy_pass http://functions_upstream/task-media;');
  });

  it('is otherwise set up exactly like every other function', () => {
    const common = (block: string[]) => block.filter((line) => !/^(proxy_pass|error_log) /.test(line));
    expect(common(taskMedia())).toEqual(common(locationBlock('/functions/v1/')));
  });
});
