/**
 * @file WebVSP coding and comment style suite for Node.
 * @license LGPL-3.0-or-later
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { WEBVSP_PROJECT_SOURCES } from '../scripts/project-sources.mjs';
import { parseArgs } from 'node:util';
import { WEBVSP_SOURCE_STYLE } from './source-style.js';

/**
 * Selects project sources and writes line-numbered diagnostics without starting Electron.
 */
class WEBVSP_STYLE_RUNNER {

  /**
   * Runs selected checks, always including parse errors.
   * @param {string[]} args Arguments following the tester path.
   * @returns {number} Zero for a successful scan, one for strict findings, two for errors.
   */
  static run(args) {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
      suite: { type: 'string', default: 'style' },
      changed: { type: 'boolean', default: false },
      rule: { type: 'string', multiple: true, default: [] },
      'fail-on-any': { type: 'boolean' },
      'no-report-file': { type: 'boolean' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    } });
    if(values.help) {
      console.log([
        'node tester --suite=style [files or directories]',
        '  --changed         Check staged, unstaged and untracked files',
        '  --rule NAME       Select a rule (repeatable)',
        '  --fail-on-any     Exit 1 for findings, 2 for syntax or command errors',
        '  --no-report-file  Skip temp/style-report.json',
        '  --json            Print the complete JSON report',
        'Rules: ' + WEBVSP_SOURCE_STYLE.rules.join(', ')
      ].join('\n'));
      return 0;
    }
    if(values.suite !== 'style') {
      throw new Error('Use --suite=style for source checks.');
    }
    for(const rule of values.rule) {
      if(!WEBVSP_SOURCE_STYLE.rules.includes(rule)) {
        throw new Error('Unknown style rule ' + rule);
      }
    }
    const files = WEBVSP_PROJECT_SOURCES.sources(positionals, values.changed);
    const findings = [];
    const counts = {};
    for(const file of files) {
      const source = readFileSync(path.join(WEBVSP_PROJECT_SOURCES.root, file), 'utf8');
      for(const finding of new WEBVSP_SOURCE_STYLE(file).check(source)) {
        if(values.rule.length && finding.rule !== 'syntax' && !values.rule.includes(finding.rule)) {
          continue;
        }
        findings.push(finding);
        counts[finding.rule] = (counts[finding.rule] ?? 0) + 1;
      }
    }
    const output = JSON.stringify({ files: files.length, sources: files, total: findings.length, counts, findings }, null, 2);
    if(!values['no-report-file']) {
      mkdirSync(path.join(WEBVSP_PROJECT_SOURCES.root, 'temp'), { recursive: true });
      writeFileSync(path.join(WEBVSP_PROJECT_SOURCES.root, 'temp/style-report.json'), output + '\n');
    }
    if(values.json) {
      console.log(output);
    } else {
      for(const item of findings.slice(0, 30)) {
        console.log(item.file + ':' + item.line + ':' + item.column + ' [' + item.rule + '] ' + item.message);
      }
      console.log(files.length + ' files scanned, ' + findings.length + ' findings.');
      if(findings.length) {
        console.log(counts);
      }
      if(!values['no-report-file']) {
        console.log('Report saved to temp/style-report.json');
      }
    }
    if(counts.syntax) {
      return 2;
    }
    return findings.length && values['fail-on-any'] ? 1 : 0;
  }
}

try {
  if(process.argv[2] === '--test-module=source-style') {
    await import('./tests/source-style.test.js');
  } else {
    process.exitCode = WEBVSP_STYLE_RUNNER.run(process.argv.slice(2));
  }
} catch(error) {
  console.error(error.message);
  process.exitCode = 2;
}
