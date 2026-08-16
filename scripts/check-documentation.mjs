/**
 * @file Enforces source documentation coverage for TypeScript classes and Rust declarations.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';

/**
 * Documentation coverage checker for TypeScript and Rust sources.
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
    const typeScriptFiles = await this.collectFiles(path.join(this.root, 'src'), '.ts');
    const rustFiles = await this.collectFiles(path.join(this.root, 'rust', 'src'), '.rs');
    const failures = [
      ...await this.checkTypeScript(typeScriptFiles),
      ...await this.checkRust(rustFiles)
    ];

    if(failures.length > 0) {
      console.error(`Documentation check failed with ${failures.length} issue(s):`);
      failures.forEach((failure) => console.error(`- ${failure}`));
      process.exitCode = 1;
      return;
    }

    console.log(
      `Documentation check passed (${typeScriptFiles.length} TypeScript files, ${rustFiles.length} Rust files).`
    );
  }

  /**
   * Recursively collects files with the requested extension.
   * @param {string} directory Directory to scan.
   * @param {string} extension File extension to include.
   * @returns {Promise<string[]>} Matching absolute file paths.
   */
  async collectFiles(directory, extension) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];

    for(const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      if(entry.isDirectory()) {
        files.push(...await this.collectFiles(entryPath, extension));
      } else if(entry.name.endsWith(extension)) {
        files.push(entryPath);
      }
    }

    return files.sort();
  }

  /**
   * Returns the display name for a TypeScript class member.
   * @param {import('typescript').ClassElement} member Class member declaration.
   * @param {import('typescript').SourceFile} sourceFile Owning source file.
   * @returns {string} Human-readable member name.
   */
  getMemberName(member, sourceFile) {
    if(ts.isConstructorDeclaration(member)) {
      return 'constructor';
    }
    return member.name?.getText(sourceFile) ?? '<anonymous>';
  }

  /**
   * Checks whether a TypeScript node has a leading JSDoc block.
   * @param {import('typescript').Node} node Node to inspect.
   * @param {import('typescript').SourceFile} sourceFile Owning source file.
   * @returns {boolean} True when a JSDoc block directly precedes the node.
   */
  hasTypeScriptDocumentation(node, sourceFile) {
    const leadingText = sourceFile.text.slice(node.getFullStart(), node.getStart(sourceFile));
    return /\/\*\*[\s\S]*?\*\/\s*$/.test(leadingText);
  }

  /**
   * Visits a syntax node and records undocumented TypeScript class members.
   * @param {import('typescript').Node} node Syntax node to visit.
   * @param {import('typescript').SourceFile} sourceFile Owning source file.
   * @param {string} file Source file path.
   * @param {string[]} failures Documentation failures.
   */
  visitTypeScriptNode(node, sourceFile, file, failures) {
    if(ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      const className = node.name?.getText(sourceFile) ?? '<anonymous class>';
      for(const member of node.members) {
        const isFunctionProperty = ts.isPropertyDeclaration(member)
          && (
            (member.initializer && (
              ts.isArrowFunction(member.initializer)
              || ts.isFunctionExpression(member.initializer)
            ))
            || (member.type && ts.isFunctionTypeNode(member.type))
          );
        const isMethod = ts.isConstructorDeclaration(member)
          || ts.isMethodDeclaration(member)
          || ts.isGetAccessorDeclaration(member)
          || ts.isSetAccessorDeclaration(member)
          || isFunctionProperty;
        if(isMethod && !this.hasTypeScriptDocumentation(member, sourceFile)) {
          const position = sourceFile.getLineAndCharacterOfPosition(member.getStart(sourceFile));
          failures.push(
            `${path.relative(this.root, file)}:${position.line + 1} ${className}.${this.getMemberName(member, sourceFile)}`
          );
        }
      }
    }
    ts.forEachChild(node, (child) => this.visitTypeScriptNode(child, sourceFile, file, failures));
  }

  /**
   * Reports undocumented constructors, methods, and accessors in TypeScript classes.
   * @param {string[]} files TypeScript files to inspect.
   * @returns {Promise<string[]>} Documentation failures.
   */
  async checkTypeScript(files) {
    const failures = [];

    for(const file of files) {
      const sourceText = await readFile(file, 'utf8');
      const sourceFile = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true);
      this.visitTypeScriptNode(sourceFile, sourceFile, file, failures);
    }

    return failures;
  }

  /**
   * Checks whether a Rust source line declares a documented item.
   * @param {string} line Source line to inspect.
   * @returns {boolean} True for functions, named types, traits, and modules.
   */
  isRustDeclaration(line) {
    const visibility = '(?:pub(?:\\([^)]*\\))?\\s+)?';
    const functionPrefix = '(?:(?:async|const|unsafe)\\s+)*(?:extern\\s+[^\\s]+\\s+)?';
    const functionPattern = new RegExp(
      `^\\s*${visibility}${functionPrefix}fn\\s+[A-Za-z_][A-Za-z0-9_]*`
    );
    const itemPattern = new RegExp(
      `^\\s*${visibility}(?:struct|enum|trait|type|mod)\\s+[A-Za-z_][A-Za-z0-9_]*`
    );
    return functionPattern.test(line) || itemPattern.test(line);
  }

  /**
   * Checks whether a Rust declaration has a directly associated doc comment.
   * @param {string[]} lines Source lines.
   * @param {number} declarationIndex Declaration line index.
   * @returns {boolean} True when the declaration is preceded by a Rust doc comment.
   */
  hasRustDocumentation(lines, declarationIndex) {
    let index = declarationIndex - 1;
    while(index >= 0 && /^\s*#\[/.test(lines[index])) {
      index -= 1;
    }
    return index >= 0 && /^\s*\/\/\//.test(lines[index]);
  }

  /**
   * Reports missing module and declaration documentation in Rust sources.
   * @param {string[]} files Rust files to inspect.
   * @returns {Promise<string[]>} Documentation failures.
   */
  async checkRust(files) {
    const failures = [];

    for(const file of files) {
      const sourceText = await readFile(file, 'utf8');
      const lines = sourceText.split(/\r?\n/);
      const firstContent = lines.find((line) => line.trim().length > 0) ?? '';
      if(!firstContent.trimStart().startsWith('//!')) {
        failures.push(`${path.relative(this.root, file)}:1 missing module documentation`);
      }

      lines.forEach((line, index) => {
        if(this.isRustDeclaration(line) && !this.hasRustDocumentation(lines, index)) {
          failures.push(`${path.relative(this.root, file)}:${index + 1} ${line.trim()}`);
        }
      });
    }

    return failures;
  }
}

await new WEBVSP_DOCUMENTATION_CHECKER().run();
