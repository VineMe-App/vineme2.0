import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';

const VERIFY_EMAIL_HTML_PATH = path.resolve(
  __dirname,
  '../public/auth/verify-email.html'
);

function loadVerifyEmailHtml(): { bodyNodes: Node[]; script: string } {
  const html = fs.readFileSync(VERIFY_EMAIL_HTML_PATH, 'utf8');
  const parsedDoc = new DOMParser().parseFromString(html, 'text/html');
  const scriptEl = parsedDoc.querySelector('script');
  if (!scriptEl?.textContent) {
    throw new Error('Expected an inline <script> tag in verify-email.html');
  }
  const script = scriptEl.textContent;
  scriptEl.remove();
  const bodyNodes = Array.from(parsedDoc.body.childNodes).map((node) =>
    document.importNode(node, true)
  );
  return { bodyNodes, script };
}

function runVerifyEmailScript(urlSuffix: string): {
  assignedHrefs: string[];
  script: string;
} {
  const { bodyNodes, script } = loadVerifyEmailHtml();
  document.body.replaceChildren(...bodyNodes);

  const parsed = new URL(
    urlSuffix,
    'https://vineme.app/auth/verify-email.html'
  );
  const assignedHrefs: string[] = [];

  const locationStub = {
    origin: parsed.origin,
    search: parsed.search,
    hash: parsed.hash,
    get href() {
      return assignedHrefs[assignedHrefs.length - 1] ?? parsed.href;
    },
    set href(value: string) {
      assignedHrefs.push(value);
    },
  };

  const sandboxWindow = {
    location: locationStub,
  };

  const context = vm.createContext({
    window: sandboxWindow,
    document,
    URL,
    URLSearchParams,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    console,
  });

  vm.runInContext(script, context);
  return { assignedHrefs, script };
}

describe('public/auth/verify-email.html', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('never redirects to untrusted external URLs or non-HTTP schemes when upn is set', () => {
    vi.useFakeTimers();

    const vectors = [
      '?upn=1&redirect=https%3A%2F%2Fexample.invalid%2Fcanary',
      '?upn=1&redirect=custom-scheme%3Acanary',
      '#upn=1&url=https%3A%2F%2Fexample.invalid%2Fhash-canary',
    ];

    for (const vector of vectors) {
      const { assignedHrefs } = runVerifyEmailScript(vector);
      expect(assignedHrefs).toEqual(['vineme://auth/verify-email']);
      for (const href of assignedHrefs) {
        expect(href).toMatch(/^vineme:\/\/auth\/verify-email(\?.*)?$/);
        expect(href).not.toContain('example.invalid');
        expect(href).not.toContain('custom-scheme');
      }
    }
  });

  it('ignores protocol-relative redirects and malformed percent-encoding without throwing', () => {
    vi.useFakeTimers();

    const malformedInputs = [
      '?redirect=%2F%2Fevil.example%2Fpath',
      '?redirect=//evil.example/path',
      '?redirect=/\\evil.example/path',
      '?upn=1&redirect=%E0%A4%A',
      '?redirect=%ZZ',
    ];

    for (const input of malformedInputs) {
      const { assignedHrefs } = runVerifyEmailScript(input);
      expect(assignedHrefs).toEqual(['vineme://auth/verify-email']);
    }
  });

  it('preserves legitimate Supabase tokens and relative redirect paths in the deep link', () => {
    vi.useFakeTimers();

    const { assignedHrefs } = runVerifyEmailScript(
      '?redirect=/profile/communication&email=user%40example.com&type=signup#access_token=tok1&refresh_token=tok2'
    );

    expect(assignedHrefs).toHaveLength(1);
    const deepLink = new URL(assignedHrefs[0]);
    expect(deepLink.protocol).toBe('vineme:');
    expect(`${deepLink.host}${deepLink.pathname}`).toBe('auth/verify-email');
    expect(deepLink.searchParams.get('access_token')).toBe('tok1');
    expect(deepLink.searchParams.get('refresh_token')).toBe('tok2');
    expect(deepLink.searchParams.get('redirect')).toBe(
      '/profile/communication'
    );
    expect(deepLink.searchParams.get('email')).toBe('user@example.com');
    expect(deepLink.searchParams.get('type')).toBe('signup');
  });

  it('renders the fallback link with DOM APIs instead of innerHTML', () => {
    vi.useFakeTimers();

    const { script } = runVerifyEmailScript(
      '?redirect=/profile/communication&email=%22%3E%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E'
    );
    expect(script).not.toContain('innerHTML');

    vi.advanceTimersByTime(2000);

    expect(document.querySelector('img')).toBeNull();
    const link = document.querySelector('a');
    expect(link).not.toBeNull();
    expect(link?.textContent).toBe('Open VineMe App');
    expect(link?.getAttribute('href')).toMatch(
      /^vineme:\/\/auth\/verify-email\?redirect=%2Fprofile%2Fcommunication&email=/
    );
  });
});
