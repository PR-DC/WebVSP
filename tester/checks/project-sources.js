/**
 * @file Shared inventory for WebVSP coding style and documentation checks.
 * @license LGPL-3.0-or-later
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Finds maintained sources in a checkout or unpacked source tree.
 */
export class WEBVSP_PROJECT_SOURCES {

  /**
   * Repository root, independent of the invoking shell's working directory.
   */
  static root = fileURLToPath(new URL('../../', import.meta.url));

  /**
   * Selects tracked and new files. Changed mode includes staged and unstaged edits.
   * @param {string[]} paths Optional files and directories relative to the invoking shell.
   * @param {boolean} changed Include only changed paths.
   * @returns {string[]} Sorted project-relative paths.
   */
  static sources(paths, changed) {
    const git = (args) => execFileSync('git', [...args, '-z', '--'], {
      cwd: this.root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
    }).split('\0').filter(Boolean);
    const scopes = paths.map((file) => path.relative(this.root, path.resolve(file)).replaceAll('\\', '/'));
    const excluded = new Set(['.git', 'node_modules', 'vendor', 'dist', 'release', 'temp', 'third_party',
      'external', 'deps', 'build', '.emsdk']);
    const files = new Set();
    if(existsSync(path.join(this.root, '.git'))) {
      const tracked = changed ? [...git(['diff', '--name-only', '--diff-filter=ACMRT']),
        ...git(['diff', '--cached', '--name-only', '--diff-filter=ACMRT'])] : git(['ls-files', '--cached']);
      for(const file of [...tracked, ...git(['ls-files', '--others', '--exclude-standard'])]) {
        files.add(file);
      }
      for(const file of git(['ls-files', '--deleted'])) {
        files.delete(file);
      }
    } else if(changed) {
      throw new Error('--changed requires a Git checkout.');
    } else {
      const folders = [''];
      for(const folder of folders) {
        for(const entry of readdirSync(path.join(this.root, folder), { withFileTypes: true })) {
          const file = path.posix.join(folder, entry.name);
          if(entry.isDirectory() && !excluded.has(entry.name)) {
            folders.push(file);
          } else if(entry.isFile()) {
            files.add(file);
          }
        }
      }
    }
    const selected = [...files].filter((file) => !file.split('/').some((part) => excluded.has(part)) &&
      /\.(?:[cm]?js|html|cpp|cc|cxx|c\+\+|h|hpp|hh|hxx|inl|ipp|tpp)$/i.test(file) &&
      (!scopes.length || scopes.some((scope) => !scope || file === scope || file.startsWith(scope + '/')))).sort();
    if(!changed && !selected.length) {
      throw new Error('No source files matched the requested paths.');
    }
    return selected;
  }
}
