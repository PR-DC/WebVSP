/**
 * @file Checks JavaScript class JSDoc and C++ author and implementation documentation.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { parse } from 'acorn';
import { WEBVSP_CPP_DOCUMENTATION } from './cpp-documentation.mjs';

/**
 * Documentation coverage checker for JavaScript and C++ sources.
 */
class WEBVSP_DOCUMENTATION_CHECKER {

  /**
   * Creates a documentation checker for the repository.
   * @param {string} root Repository root.
   */
  constructor(root = process.cwd()) {
    this.root = root;
  }

  /**
   * Checks all supported source files and reports missing documentation.
   */
  async run() {
    const javaScriptFiles = await this.collectFiles(path.join(this.root, 'src'), /\.[cm]?js$/);
    const cppFiles = await this.collectFiles(path.join(this.root, 'cpp'), /\.(cpp|h)$/);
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
   * Recursively collects files with the requested extension.
   * @param {string} directory Directory to scan.
   * @param {RegExp} extension File extension to include.
   * @returns {Promise<string[]>} Matching absolute file paths.
   */
  async collectFiles(directory, extension) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];

    for(const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      if(entry.isDirectory()) {
        files.push(...await this.collectFiles(entryPath, extension));
      } else if(extension.test(entry.name)) {
        files.push(entryPath);
      }
    }

    return files.sort();
  }

  /**
   * Visits the syntax tree and checks each class member's leading comment.
   * @param {object} node JavaScript syntax node.
   * @param {string} source Source text.
   * @param {string} file Source file path.
   * @param {Map<number, object>} docEndings JSDoc blocks indexed by their end offset.
   * @param {string[]} failures Documentation failures.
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
          failures.push(`${path.relative(this.root, file)}:${member.loc.start.line} ${name}.${key}`);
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
        sourceType: file.endsWith('.cjs') ? 'script' : 'module',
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
      const label = path.relative(this.root, file);
      const header = /^\s*\/\*\*[\s\S]*?\*\//.exec(source)?.[0] ?? '';
      if(!/^\s*\* @file\s+\S/m.test(header) || !/^\s*\* @author\s+\S/m.test(header)) {
        failures.push(label + ':1 needs a file description and author credit.');
      }
      const entries = WEBVSP_CPP_DOCUMENTATION.implementations(source);
      count += entries.length;
      for(const { line, name, comment, args = [], templates = [], returns } of entries) {
        const report = (issue) => failures.push(`${label}:${line} ${name} ${issue}`);
        if(!comment.startsWith('/**') || !/^\s*\*\s+(?:@brief\s+)?[^\s@*]/m.test(comment)) {
          report('needs a Doxygen block with a description.');
        }
        for(const [tag, expected] of [['param', args], ['tparam', templates]]) {
          const documented = [...comment.matchAll(new RegExp(`^\\s*\\* @${tag}(?:\\[[^\\]]+\\])?\\s+(\\w+)\\s+[^\\s@*]`, 'gm'))]
            .map(([, name]) => name);
          if(documented.join(' ') !== expected.join(' ')) {
            report(`needs matching @${tag} descriptions in declaration order (${expected.join(', ') || 'none'}).`);
          }
        }
        if(returns && !/^\s*\* @returns?\s+[^\s@*]/m.test(comment)) {
          report('needs a @return description.');
        }
      }
    }
    return { failures, count };
  }
}

await new WEBVSP_DOCUMENTATION_CHECKER().run();
