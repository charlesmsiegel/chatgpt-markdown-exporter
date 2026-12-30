import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/* MV3 There are a few constraints after the migration“Local pass, stores will reject”, Or“No mistakes, no mistakes”:
 *
 *   - Firefox of data_collection_permissions When missing, AMO You’ll refuse to submit a new submission
 *   - strict_min_version Less than 109 The old version Firefox Upgrade will directly disable Extension
 *   - Chrome has _locales/ Shortfall default_locale Report Extension is invalid
 *
 * All of this belongs to manifest Contract, unit tests are not exposed to the product, and therefore solidified at the source level.
 * and manifest-i18n.test.ts Same paragraph approach: read the configuration text to make a statement, and avoid running a build here. */

const root = process.cwd();
const wxtConfig = readFileSync(resolve(root, 'wxt.config.ts'), 'utf-8');

describe('Manifest V3 Contracts', () => {
  it('Chrome and Firefox Harmonization of outputs MV3 (WXT for firefox Default is MV2)', () => {
    // WXT Default value is firefox → 2, Other → 3; It’s the same as the two sides that have to be covered by a visible cover MV3
    expect(wxtConfig).toMatch(/manifestVersion:\s*3\b/);
  });

  it('The catalogue is dist/ (WXT default .output/)', () => {
    expect(wxtConfig).toMatch(/outDir:\s*'dist'/);
  });

  it('host Permissions to be placed host_permissions, Not in the middle of it permissions in', () => {
    // MV3 Force Split: host Match Mode In permissions I’m gonna get it Chrome Invalid Permissions
    expect(wxtConfig).toMatch(/host_permissions:\s*\[/);

    const permissions = wxtConfig.match(/permissions:\s*\[([^\]]*)\]/)?.[1] ?? '';

    expect(permissions).not.toMatch(/https?:\/\//);
  });

  it('Unused activeTab (Minimum permissions)', () => {
    // Download away downloads, Injection away scripting, Both required site visits host_permissions Overwrite
    const permissions = wxtConfig.match(/permissions:\s*\[([^\]]*)\]/)?.[1] ?? '';

    expect(permissions).not.toContain('activeTab');
    expect(permissions).toContain('downloads');
    expect(permissions).toContain('scripting');
  });

  it('Statement data_collection_permissions (AMO From 2025-11-03 Force)', () => {
    expect(wxtConfig).toMatch(/data_collection_permissions:\s*\{/);
    // No user data is collected, the value must be obtained none
    expect(wxtConfig).toMatch(/required:\s*\['none'\]/);
  });

  it('gecko.strict_min_version No less than MV3 Supporting the starting point 109', () => {
    const minVersion = wxtConfig.match(/strict_min_version:\s*'([\d.]+)'/)?.[1];

    expect(minVersion).toBeTruthy();

    // Firefox from 109 Start supporting MV3; Lower value will disable the extension directly from the old version after the upgrade
    expect(Number.parseFloat(minVersion!)).toBeGreaterThanOrEqual(109);
  });

  it('Do Not Handwritten background Fields (will overwrite) WXT of firefox/service_worker branch)', () => {
    // Firefox Not supported background.service_worker, WXT for firefox+MV3 Autooutput
    // background.scripts; Once handwritten manifest.background I’ll be right around the branch,
    // Chrome or Firefox There must be one side that fails to load.
    expect(wxtConfig).not.toMatch(/^\s*background:/m);
  });
});
