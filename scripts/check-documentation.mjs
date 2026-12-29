/**
 * @file Checks JavaScript class JSDoc and C++ author and implementation documentation.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { WEBVSP_PROJECT_SOURCES } from './project-sources.mjs';
import { parse } from 'acorn';
import { WEBVSP_CPP_DOCUMENTATION } from './cpp-documentation.mjs';

/**
 * Documentation coverage checker for JavaScript and C++ sources.
 */
class WEBVSP_DOCUMENTATION_CHECKER {

  /**
   * Checks all supported source files and reports missing documentation.
   * @returns {Promise<void>} Sets the process exit code on failure.
   */
  async run() {
    const files = WEBVSP_PROJECT_SOURCES.sources([], false).map((file) => path.join(WEBVSP_PROJECT_SOURCES.root, file));
    const javaScriptFiles = files.filter((file) => /\.[cm]?js$/i.test(file));
    const cppFiles = files.filter((file) => !/\.(?:[cm]?js|html)$/i.test(file));
    const cpp = await this.checkCpp(cppFiles);
    const failures = [...await this.checkJavaScript(javaScriptFiles), ...cpp.failures];

    if(failures.length > 0) {
      console.error(`Documentation check failed with ${failures.length} issue(s):`);
      failures.forEach((failure) => console.error(`- ${failure}`));
      process.exitCode = 1;
      return;
    }

    console.log(
      `Documentation check passed (${javaScriptFiles.length} JavaScript files, ${cpp.count} implementations in ${cppFiles.length} C++ files).`
    );
  }

  /**
   * Visits the syntax tree and checks each class member's leading comment.
   * @param {object} node JavaScript syntax node.
   * @param {string} source Source text.
   * @param {string} file Source file path.
   * @param {Map<number, object>} docEndings JSDoc blocks indexed by their end offset.
   * @param {string[]} failures Documentation failures.
   * @returns {void} Appends missing member comments to the diagnostics.
   */
  visitJavaScriptNode(node, source, file, docEndings, failures) {
    if(node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
      const name = node.id?.name ?? '<anonymous class>';
      for(const member of node.body.body) {
        let offset = member.start;
        while(offset > 0 && /\s/.test(source[offset - 1])) {
          offset -= 1;
        }
        if(!docEndings.has(offset)) {
          const key = member.key ? source.slice(member.key.start, member.key.end) : member.type;
          failures.push(`${path.relative(WEBVSP_PROJECT_SOURCES.root, file)}:${member.loc.start.line} ${name}.${key}`);
        }
      }
    }
    for(const value of Object.values(node)) {
      const children = Array.isArray(value) ? value : [value];
      for(const child of children) {
        if(child && typeof child.type === 'string') {
          this.visitJavaScriptNode(child, source, file, docEndings, failures);
        }
      }
    }
  }

  /**
   * Reports missing class member documentation in JavaScript sources.
   * @param {string[]} files JavaScript files to inspect.
   * @returns {Promise<string[]>} Documentation failures.
   */
  async checkJavaScript(files) {
    const failures = [];
    for(const file of files) {
      const source = await readFile(file, 'utf8');
      const docEndings = new Map();
      const tree = parse(source, {
        ecmaVersion: 'latest',
        sourceType: /\.cjs$/i.test(file) || file === path.join(WEBVSP_PROJECT_SOURCES.root, 'js/preload.js') ? 'script' : 'module',
        locations: true,
        onComment: (isBlock, text, start, end) => {
          if(isBlock && text.startsWith('*')) {
            docEndings.set(end, { start, text });
          }
        }
      });
      this.visitJavaScriptNode(tree, source, file, docEndings, failures);
    }
    return failures;
  }

  /**
   * Checks author credits and implementation documentation in C++ sources and headers.
   * @param {string[]} files C++ files to inspect.
   * @returns {Promise<{failures: string[], count: number}>} Diagnostics and implementation count.
   */
  async checkCpp(files) {
    const failures = [];
    let count = 0;
    for(const file of files) {
      const source = await readFile(file, 'utf8');
      const label = path.relative(WEBVSP_PROJECT_SOURCES.root, file);
      count += WEBVSP_CPP_DOCUMENTATION.check(source, (line, rule, message) => {
        failures.push(`${label}:${line} [${rule}] ${message}`);
      }).length;
    }
    return { failures, count };
  }
}

await new WEBVSP_DOCUMENTATION_CHECKER().run();
