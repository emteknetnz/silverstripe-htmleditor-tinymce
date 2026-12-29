import { beforeEach, expect, test, vi } from 'vitest';

const FAKE = { name: 'fake tinymce' };

let loadTinyMce: (baseUrl: string) => Promise<unknown>;

beforeEach(async () => {
  vi.resetModules();
  Reflect.deleteProperty(window, 'tinymce');
  document.querySelectorAll('script').forEach((script) => script.remove());
  ({ loadTinyMce } = await import('../loadTinyMce'));
});

const findScripts = (path = '/tiny/base/tinymce.min.js') =>
  Array.from(document.querySelectorAll('script')).filter(
    (script) => new URL(script.src, window.location.href).pathname === path,
  );

const getScript = (): HTMLScriptElement => {
  const script = findScripts()[0];
  if (!script) {
    throw new Error('No script tag for TinyMCE');
  }
  return script;
};

const completeLoad = () => {
  Object.assign(window, { tinymce: FAKE });
  getScript().dispatchEvent(new Event('load'));
};

test('two calls add one script tag and share one load', async () => {
  const first = loadTinyMce('/tiny/base');
  const second = loadTinyMce('/tiny/base');
  expect(findScripts()).toHaveLength(1);
  completeLoad();
  expect(await first).toBe(FAKE);
  expect(await second).toBe(FAKE);
  const third = await loadTinyMce('/tiny/base');
  expect(third).toBe(FAKE);
  expect(findScripts()).toHaveLength(1);
});

test('a failed load rejects every waiting call, and the next call tries again', async () => {
  const waiting = Promise.allSettled([loadTinyMce('/tiny/base'), loadTinyMce('/tiny/base')]);
  const failed = getScript();
  failed.dispatchEvent(new Event('error'));
  const results = await waiting;
  results.forEach((result) => {
    expect(result.status).toBe('rejected');
    expect(result.status === 'rejected' && result.reason).toBeInstanceOf(Error);
  });
  const third = loadTinyMce('/tiny/base');
  const added = findScripts().filter((script) => script !== failed);
  expect(added).toHaveLength(1);
  Object.assign(window, { tinymce: FAKE });
  added[0]?.dispatchEvent(new Event('load'));
  expect(await third).toBe(FAKE);
  const count = findScripts().length;
  await loadTinyMce('/tiny/base');
  expect(findScripts()).toHaveLength(count);
});

test('a script that defines no tinymce is a failed load', async () => {
  const first = expect(loadTinyMce('/tiny/base')).rejects.toBeInstanceOf(Error);
  const failed = getScript();
  failed.dispatchEvent(new Event('load'));
  await first;
  // The second load stays open, because no event reaches its script
  void loadTinyMce('/tiny/base');
  expect(findScripts().filter((script) => script !== failed)).toHaveLength(1);
});

test('a call for another folder shares the load of the page', async () => {
  const first = loadTinyMce('/tiny/base');
  completeLoad();
  await first;
  const other = await loadTinyMce('/other/base');
  expect(findScripts('/other/base/tinymce.min.js')).toHaveLength(0);
  expect(other).toBe(FAKE);
});
