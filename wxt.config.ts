import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  // Unified i18n Mechanisms: locales/ It’s the only source of the case,
  // Generate both manifest It’s for you _locales/*/messages.json, It’s also for the code i18n.t() use.
  modules: ['@wxt-dev/i18n/module'],
  // The catalogue is re-established dist/ (WXT default .output/).
  // The actual catalogue is still dist/<browser>-mv<version>/, by outDirTemplate Spell.
  outDir: 'dist',
  // Chrome and Firefox Harmonization of outputs Manifest V3.
  // WXT Default to firefox Out MV2, Here’s the visible cover; the product becomes dist/firefox-mv3/.
  // We need to get back MV2 Time Available CLI Overwrite: wxt build -b firefox --mv2
  manifestVersion: 3,
  hooks: {
    // WXT Yes entrypoints/ Down *.test.ts As entry point,
    // Conflict with the same name file build Report “Multiple entrypoints with the same name”.
    'entrypoints:found': (_wxt, entrypoints) => {
      for (let index = entrypoints.length - 1; index >= 0; index -= 1) {
        if (/\.test\.[jt]sx?$/.test(entrypoints[index].inputPath)) {
          entrypoints.splice(index, 1);
        }
      }
    },
  },
  manifest: {
    // Localized name/Description/Toolbar Title.Chrome The hard rules of the:
    // Product _locales/ Time manifest Yes, I must default_locale, Otherwise, report Extension is invalid;
    // No, no, no _locales/ It’s important to omit it._locales is located in public/ It’s only gonna happen WXT Copy Income.
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // Minimum permissions: activeTab Never used (downloading away) downloads, Injection away scripting,
    // The site access required for both has been provided by host_permissions Overwrite), MV3 Remove when moving.
    permissions: ['downloads', 'scripting'],
    host_permissions: [
      'https://chatgpt.com/*',
      'https://chat.openai.com/*',
    ],
    action: {
      default_title: '__MSG_extDefaultTitle__',
    },
    icons: {
      16: '/icons/icon-16.png',
      48: '/icons/icon-48.png',
      128: '/icons/icon-128.png',
    },
    browser_specific_settings: {
      gecko: {
        id: 'archive-export@charlesmsiegel.github.io',
        // Firefox from 109 Start supporting manifest_version 3; No lower limit
        // The old version will be upgraded and unable to solve MV3 Disable extension directly.
        strict_min_version: '109.0',
        // True statement“No data collection”.AMO From 2025-11-03 Starts the extension for new ups;
        // addons-linter for“Low version + Field”Group not misreported (old version ignores unknown keys)).
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  },
  zip: {
    excludeSources: [
      '.github/**',
      'scripts/**',
      '**/*.test.*',
    ],
  },
});
