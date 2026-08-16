/**
 * @file WebVSP prepare tests script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Marks browser-targeted compiler output as ES modules for Node regression tests.
 */
class WEBVSP_TEST_PREPARER {

  async run() {
    const output = path.join(process.cwd(), 'dist', 'renderer', 'package.json');
    await writeFile(output, `${JSON.stringify({ type: 'module' }, null, 2)}\n`, 'utf8');
  }
}

await new WEBVSP_TEST_PREPARER().run();
