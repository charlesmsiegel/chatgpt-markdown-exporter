import { fakeBrowser } from '@webext-core/fake-browser';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Test Environment Completion WXT Auto Import and Browser API:
// - defineBackground / defineContentScript by WXT Injection during construction
// - browser Use of official @webext-core/fake-browser (wxt  Reliance, support  spy/reset)
globalThis.defineBackground = (fn: unknown) => fn;
globalThis.defineContentScript = (options: unknown) => options;
globalThis.browser = fakeBrowser;

/* fake-browser 2.x of runtime.sendMessage Press only Chrome Back to semantics awaiting return true The listening device,
 * And the project monitor returns Promise; Here v1 Semantic recovery of ”waiting for listening” Promise Take the first result”,
 * Let the test continue to cover the true message processing logic. */
fakeBrowser.runtime.sendMessage = (async (message: unknown) => {
  if (!fakeBrowser.runtime.onMessage.hasListeners()) {
    throw new Error('No listeners available');
  }

  const results = await fakeBrowser.runtime.onMessage.trigger(message, {}, () => {});

  return results.find(result => result !== undefined);
}) as never;

/* i18n Once the interface file is unified, it’s passed browser.i18n.getMessage Read,
 * And fake-browser of i18n - I’m on it“Throw the wrong thing”The stake.
 * Here you can do it in the real browser syntax: read the construction product _locales - Yes messages.json,
 * - Put it on key , the dots are pegged, unknown key Return empty string (Chrome and Firefox That’s all). */
const defaultLocale = 'en';

function loadTestMessages(): Record<string, { message: string }> {
  // Directly Read Document Source (src/locales/*.json), Avoid dependency wxt prepare  The products of the
  const out: Record<string, { message: string }> = {};

  try {
    const nested = JSON.parse(
      readFileSync(resolve(process.cwd(), 'src/locales', `${defaultLocale}.json`), 'utf-8'),
    );

    const walk = (obj: Record<string, unknown>, prefix: string): void => {
      for (const [key, value] of Object.entries(obj)) {
        const name = prefix ? `${prefix}_${key}` : key;

        if (typeof value === 'object' && value !== null) {
          walk(value as Record<string, unknown>, name);
        }
        else {
          out[name] = { message: String(value) };
        }
      }
    };

    walk(nested, '');
  }
  catch {
    // The missing files should not have all the tests hanging
  }

  return out;
}

type I18nStub = {
  getMessage: (key: string, substitutions?: string | string[]) => string;
  getUILanguage: () => string;
  getAcceptLanguages?: () => Promise<string[]>;
};

const messages = loadTestMessages();
const i18nStub = fakeBrowser.i18n as unknown as I18nStub;

i18nStub.getMessage = (key: string, substitutions?: string | string[]): string => {
  const raw = messages[key.replaceAll('.', '_')]?.message;

  if (!raw) {
    return '';
  }

  if (substitutions === undefined) {
    return raw;
  }

  const list = Array.isArray(substitutions) ? substitutions : [substitutions];

  // Chrome Semantics: $1..$9 Replace by Location
  return raw.replace(/\$(\d)/g, (match, index) => {
    const value = list[Number(index) - 1];

    return value === undefined ? match : value;
  });
};

i18nStub.getUILanguage ??= () => defaultLocale;

// jsdom Not achieved Object URL, And background of Firefox Download path depends on it
if (typeof URL.createObjectURL !== 'function') {
  let objectUrlId = 0;
  const objectUrls = new Set<string>();

  URL.createObjectURL = () => {
    const url = `blob:test/${objectUrlId++}`;
    objectUrls.add(url);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    objectUrls.delete(url);
  };
}

// Node 22 Down fetch/Response return Node Native Blob, And jsdom of FileReader,
// createObjectURL Only admit it jsdom Your own Blob, Result readAsDataURL Report
// "parameter 1 is not of type 'Blob'" (Node 24 It’s perfect for both, so it’s just CI Exposure).
// There’s only one real browser Blob It’s a test environment to divide. It needs to be leveled.
const NativeBlob = globalThis.Blob;

if (typeof globalThis.Response === 'function') {
  const originalBlob = globalThis.Response.prototype.blob;

  globalThis.Response.prototype.blob = async function blob(): Promise<Blob> {
    const raw = await originalBlob.call(this);

    // It’s already in the environment Blob Directly reuse when achieved, avoiding multiple copies
    if (raw instanceof NativeBlob) {
      return raw;
    }

    return new NativeBlob([await raw.arrayBuffer()], { type: raw.type });
  };
}
