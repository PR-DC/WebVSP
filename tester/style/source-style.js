/**
 * @file WebVSP source and comment checks adapted from FlightControl's PRDC_SOURCE_STYLE.
 * @license LGPL-3.0-or-later
 */

import { parse } from 'acorn';
import { WEBVSP_CPP_DOCUMENTATION } from '../checks/cpp-documentation.js';

/**
 * @typedef {object} StyleFinding
 * @property {string} file Project-relative path.
 * @property {number} line One-based source line.
 * @property {number} column One-based source column.
 * @property {string} rule Stable diagnostic identifier.
 * @property {string} message Correction to make.
 */

const functions = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const statements = new Set(['VariableDeclaration', 'ExpressionStatement', 'ReturnStatement', 'ThrowStatement',
  'BreakStatement', 'ContinueStatement', 'DebuggerStatement', 'DoWhileStatement', 'ImportDeclaration',
  'ExportAllDeclaration', 'PropertyDefinition']);

/**
 * Inspects source text without importing or executing the inspected application.
 */
export class WEBVSP_SOURCE_STYLE {

  /**
   * Rule names accepted by the command line.
   */
  static rules = ['syntax', 'file-header', 'file-name', 'module', 'import-extension', 'class-name', 'class-export',
    'method-name', 'field-name', 'standalone-function', 'jsdoc-description', 'jsdoc-spacing', 'jsdoc-tags',
    'if-spacing', 'for-spacing', 'brace-spacing', 'indent', 'quotes', 'semicolon', 'native-doc', 'native-spacing',
    'generated-data'];

  /**
   * Associates diagnostics with a project source path.
   * @param {string} file Project-relative source filename.
   */
  constructor(file) {
    this.file = file.replaceAll('\\', '/');
  }

  /**
   * Records a location relative to the enclosing document for inline scripts.
   * @param {object} node Acorn node, token or comment with source coordinates.
   * @param {string} rule Diagnostic identifier.
   * @param {string} message Description of the issue.
   * @returns {void} Appends a finding.
   */
  report(node, rule, message) {
    const { line, column } = node.loc.start;
    this.findings.push({ file: this.file, line: line + this.offset, column: column + 1 +
      (line === 1 ? this.column : 0), rule, message });
  }

  /**
   * Checks one maintained source file, including executable inline HTML scripts.
   * @param {string} source Complete source text.
   * @returns {StyleFinding[]} Findings ordered by source location.
   */
  check(source) {
    this.findings = [];
    this.offset = 0;
    this.column = 0;
    if(/\.html$/i.test(this.file)) {
      const scripts = /<!--[\s\S]*?-->|(<script\b([^>]*)>)([\s\S]*?)<\/script\s*>/gi;
      for(const match of source.matchAll(scripts)) {
        const [, opening, attributes, body] = match;
        if(!opening || /\bsrc\s*=/i.test(attributes)) {
          continue;
        }
        const type = /\btype\s*=\s*["']?([^\s"']+)/i.exec(attributes)?.[1].toLowerCase();
        if(type && !/^(module|(?:text|application)\/(?:java|ecma)script)$/.test(type)) {
          continue;
        }
        const before = source.slice(0, match.index + opening.length).split(/\r\n?|\n/);
        this.offset = before.length - 1;
        this.column = before.at(-1).length;
        this.script(body, type === 'module' ? 'module' : 'script');
      }
    } else if(/\.[cm]?js$/i.test(this.file)) {
      this.script(source, this.file === 'js/preload.js' || /\.cjs$/i.test(this.file) ? 'script' : 'module');
    } else {
      const report = (line, rule, message) => this.report({ loc: { start: { line, column: 0 } } }, rule, message);
      const entries = WEBVSP_CPP_DOCUMENTATION.check(source, report, (line, name) => {
        report(line, 'standalone-function', 'Move ' + name + ' into its owning class.');
      });
      const lines = source.split(/\r\n?|\n/);
      for(const entry of entries) {
        if(entry.comment) {
          let index = entry.line - 2;
          while(index >= 0 && !lines[index].trim()) {
            index--;
          }
          const first = index + 2 - entry.comment.split(/\r\n?|\n/).length;
          if(first > 1 && lines[first - 2].trim()) {
            report(first, 'native-spacing', 'Insert a blank line before Doxygen.');
          }
        }
      }
    }
    return this.findings.sort((a, b) => a.line - b.line || a.column - b.column);
  }

  /**
   * Parses a script and indexes adjacent JSDoc blocks by their ending offset.
   * @param {string} source File or inline script body.
   * @param {string} sourceType Acorn module or script mode.
   * @returns {void} Collects syntax or style findings.
   */
  script(source, sourceType) {
    this.source = source;
    this.lines = source.split(/\r\n?|\n/);
    this.docs = new Map();
    const comments = [];
    let program;
    try {
      program = parse(source, { ecmaVersion: 'latest', locations: true, sourceType, onComment: comments });
    } catch(error) {
      if(!error.loc) {
        throw error;
      }
      this.report({ loc: { start: error.loc } }, 'syntax', error.message);
      return;
    }
    if(!/\.html$/i.test(this.file)) {
      const header = comments.find((item) => item.type === 'Block');
      if(!header || source.slice(0, header.start).replace(/^#![^\r\n]*/, '').trim() ||
        !header.value.startsWith('*') || !/@file[ \t]+\S/.test(header.value)) {
        this.report(program, 'file-header', 'Start with a JSDoc @file description.');
      }
      if(!/\.c?js$/.test(this.file)) {
        this.report(program, 'file-name', 'Use the .js extension for project ES modules.');
      } else if(!this.file.startsWith('js/i18n/') && !/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.test)?\.c?js$/.test(this.file.split('/').at(-1))) {
        this.report(program, 'file-name', 'Use a lowercase, hyphenated module name.');
      }
    }
    for(const comment of comments) {
      if(comment.type === 'Block' && comment.value.startsWith('*') && !/@file\b/.test(comment.value)) {
        this.docs.set(comment.end, comment);
        const { line, column } = comment.loc.start;
        if(this.lines[line - 1].slice(0, column).trim() || this.lines[line - 2]?.trim()) {
          this.report(comment, 'jsdoc-spacing', 'Insert a blank line before JSDoc.');
        }
      }
    }
    this.classes = new Set(program.body.map((item) => item.declaration ?? item)
      .filter((item) => item.type === 'ClassDeclaration').map((item) => item.id?.name));
    // The build writes a literal JSON document into this module. Require the exact
    // serialized form, including JSON's double quotes, and disallow executable additions.
    if(this.file === 'js/ui/info-data.js') {
      const data = source.slice(program.body[0]?.start ?? 0).trim().replace(/\r\n/g, '\n');
      const prefix = 'export const infoData = ';
      try {
        const model = JSON.parse(data.slice(prefix.length, -1));
        if(data === prefix + JSON.stringify(model, null, 2) + ';' && model?.app && Array.isArray(model.usedProjects)) {
          return;
        }
      } catch(error) {
        if(!(error instanceof SyntaxError)) {
          throw error;
        }
      }
      this.report(program, 'generated-data', 'Regenerate the information module with npm run build:renderer.');
    }
    this.visit(program, []);
  }

  /**
   * Extracts a parameter name after a possibly multiline type with nested object braces.
   * @param {string} tag Text following @param.
   * @returns {string} Root or property name without optional, default and rest notation.
   */
  parameterName(tag) {
    let text = tag.trim();
    if(text.startsWith('{')) {
      let depth = 0;
      for(let i = 0; i < text.length; i++) {
        if(text[i] === '{') {
          depth++;
        } else if(text[i] === '}' && --depth === 0) {
          text = text.slice(i + 1).trimStart();
          break;
        }
      }
    }
    return /^\[?(?:\.\.\.)?([\w$]+(?:\.[\w$]+)*)/.exec(text)?.[1] ?? '';
  }

  /**
   * Checks descriptions and matches method arguments to their documentation.
   * @param {object} node Class or member declaration.
   * @param {number} start Start of the declaration including an optional export.
   * @param {string} name Display name for diagnostics.
   * @returns {void} Reports missing, duplicate and unmatched tags.
   */
  documentation(node, start, name) {
    while(start && /\s/.test(this.source[start - 1])) {
      start--;
    }
    const doc = this.docs.get(start);
    const lines = (doc?.value ?? '').split(/\r\n?|\n/).map((line) => line.replace(/^\s*\*?\s*/, '').trim());
    const text = lines.join('\n').replace(/\n(?!@)/g, ' ');
    const description = text.split(/^@/m)[0].trim() || /^@(?:description|classdesc)\s+(.+)$/m.exec(text)?.[1];
    if(!description || /^(?:TODO|FIXME|TBD)\W*$/i.test(description)) {
      this.report(node, 'jsdoc-description', 'Describe ' + name + ' in JSDoc.');
    }
    if(doc && doc.loc.start.line === doc.loc.end.line) {
      this.report(doc, 'jsdoc-spacing', 'Use multiline JSDoc for ' + name + '.');
    }
    if(!node.value?.params) {
      return;
    }
    const names = [...text.matchAll(/^@param\b(.*)$/gm)].map((match) => this.parameterName(match[1]))
      .filter((param) => !param.includes('.'));
    const remaining = new Set(names.filter(Boolean));
    const missing = [];
    let patterns = 0;
    for(let param of node.value.params) {
      if(param.type === 'AssignmentPattern') {
        param = param.left;
      }
      if(param.type === 'RestElement') {
        param = param.argument;
      }
      if(!param.name) {
        patterns++;
      } else if(!remaining.delete(param.name)) {
        missing.push('@param ' + param.name);
      }
    }
    if(remaining.size < patterns) {
      missing.push('@param for each destructured argument');
    }
    if(new Set(names).size !== names.length) {
      this.report(node, 'jsdoc-tags', name + ' has duplicate @param tags.');
    }
    if(names.includes('') || remaining.size > patterns) {
      this.report(node, 'jsdoc-tags', name + ' has an invalid or unknown @param ' + [...remaining].slice(patterns).join(', ') + '.');
    }
    if(node.kind !== 'constructor' && !/^@returns?[ \t]+\S/m.test(text)) {
      missing.push('@returns');
    }
    if(missing.length) {
      this.report(node, 'jsdoc-tags', name + ' needs ' + missing.join(', ') + '.');
    }
  }

  /**
   * Recognizes functions assigned to global or module scope while allowing callbacks.
   * @param {object} node Function declaration or expression.
   * @param {object[]} parents Ancestors from the program down to the immediate parent.
   * @returns {void} Reports functions without an owning class.
   */
  ownership(node, parents) {
    if(parents.some((item) => functions.has(item.type) || item.type === 'ClassBody')) {
      return;
    }
    let i = parents.length - 1;
    if(parents[i]?.property?.name === 'bind' && parents[i - 1]?.type === 'CallExpression') {
      i -= 2;
    }
    while(['LogicalExpression', 'ConditionalExpression', 'SequenceExpression'].includes(parents[i]?.type)) {
      i--;
    }
    const parent = parents[i];
    let target = node.type === 'FunctionDeclaration' ? node.id : null;
    if(parent.type === 'VariableDeclarator') {
      target = parent.id;
    } else if(parent.type === 'AssignmentExpression') {
      let owner = parent.left;
      while(owner.type === 'MemberExpression') {
        owner = owner.object;
      }
      if(owner === parent.left || ['window', 'globalThis', 'global', 'self', 'module', 'exports'].includes(owner.name)) {
        target = parent.left;
      }
    }
    if(target || parent.type === 'ExportDefaultDeclaration') {
      const name = target ? this.source.slice(target.start, target.end) : 'the default export';
      this.report(node, 'standalone-function', 'Move ' + name + ' into its owning class.');
    }
  }

  /**
   * Checks syntactic layout without scanning string contents or comments as code.
   * @param {object} node Acorn syntax node.
   * @param {object[]} parents Enclosing syntax nodes.
   * @returns {void} Reports punctuation, spacing and indentation findings.
   */
  layout(node, parents) {
    const parent = parents.at(-1);
    const { type, start, end } = node;
    if(type === 'Literal' && this.source[start] === '"' && !node.value.includes('\'')) {
      this.report(node, 'quotes', 'Use single quotes.');
    }
    if(type === 'IfStatement' && !this.source.startsWith('if(', start)) {
      this.report(node, 'if-spacing', 'Use if(...) spacing.');
    }
    if(/^For(?:In|Of)?Statement$/.test(type) && !this.source.startsWith(node.await ? 'for await(' : 'for(', start)) {
      this.report(node, 'for-spacing', 'Use for(...) spacing.');
    }
    const loopHeader = type === 'VariableDeclaration' && parent.type.startsWith('For') && node !== parent.body;
    const exportList = type === 'ExportNamedDeclaration' && !node.declaration;
    if((statements.has(type) || exportList) && !loopHeader && this.source[end - 1] !== ';') {
      this.report(node, 'semicolon', 'End the statement with a semicolon.');
    }
    if(type === 'ClassBody' || type === 'BlockStatement' &&
      (functions.has(parent.type) || /^(If|For|While|DoWhile|Try|Catch)/.test(parent.type))) {
      if(this.source[start - 1] !== ' ' || /\s/.test(this.source[start - 2])) {
        this.report(node, 'brace-spacing', 'Put the opening brace on the same line after one space.');
      }
    }
    if(/\.html$/i.test(this.file) || !['BlockStatement', 'ClassBody', 'Program', 'StaticBlock'].includes(parent.type)) {
      return;
    }
    const { line, column } = node.loc.start;
    const prefix = this.lines[line - 1].slice(0, column);
    const owner = parents.at(-2) ?? parent;
    // A ternary continuation can align the closing brace with the expression after '?' or ':'.
    const ownerLine = this.lines[owner.loc.start.line - 1];
    const indent = parent.type === 'Program' ? 0 : ownerLine.match(/^\s*/)[0].length + 2;
    if(parents.at(-3)?.type === 'ConditionalExpression' && /^\s*[?:] /.test(ownerLine) &&
      prefix === ' '.repeat(indent + 2)) {
      return;
    }
    if(!prefix.trim() && prefix !== ' '.repeat(indent)) {
      this.report(node, 'indent', 'Indent with ' + indent + ' spaces.');
    }
  }

  /**
   * Checks declarations, module boundaries and their nested statements.
   * @param {object} node Acorn syntax node.
   * @param {object[]} parents Mutable ancestor stack.
   * @returns {void} Adds findings to the current file report.
   */
  visit(node, parents) {
    const parent = parents.at(-1);
    if(parent) {
      this.layout(node, parents);
    }
    if(node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
      const name = node.id?.name ?? parent.id?.name ?? '(anonymous class)';
      if(!/^WEBVSP_[A-Z0-9]+(?:_[A-Z0-9]+)*$/.test(name)) {
        this.report(node, 'class-name', 'Use a descriptive WEBVSP_ class name.');
      }
      const declaration = parent.type === 'VariableDeclarator' ? parents.at(-2) : node;
      const outer = declaration === node ? parent : parents.at(-3);
      this.documentation(node, outer?.type.startsWith('Export') ? outer.start : declaration.start, name);
    } else if(node.type === 'MethodDefinition' || node.type === 'PropertyDefinition') {
      const method = node.type === 'MethodDefinition' || functions.has(node.value?.type);
      const name = node.key.name ?? this.source.slice(node.key.start, node.key.end);
      if(!node.computed && !/^_?[a-z][a-zA-Z0-9]*$/.test(name) &&
        (method || !/^(?:[A-Z][A-Z0-9_]*|[a-z][a-z0-9_]*)$/.test(name))) {
        this.report(node.key, method ? 'method-name' : 'field-name', 'Use project naming for ' + name + '.');
      }
      this.documentation(node, node.start, name);
    } else if(node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression' &&
      node.left.object.type === 'ThisExpression' && !node.left.computed &&
      !/^(?:_?[a-z][a-zA-Z0-9]*|[A-Z][A-Z0-9_]*|[a-z][a-z0-9_]*)$/.test(node.left.property.name)) {
      this.report(node.left.property, 'field-name', 'Use project naming for ' + node.left.property.name + '.');
    } else if(functions.has(node.type)) {
      this.ownership(node, parents);
    } else if(node.type === 'ExportSpecifier' && this.classes.has(node.local.name) && node.exported.name !== node.local.name) {
      this.report(node, 'class-export', 'Export the class as ' + node.local.name + '.');
    }
    const specifier = node.source?.value;
    if(typeof specifier === 'string' && /^\.\.?\//.test(specifier) && !/\.\w+(?:[?#].*)?$/.test(specifier)) {
      this.report(node.source, 'import-extension', 'Include the relative module extension.');
    }
    if(this.file !== 'js/preload.js' && !/\.cjs$/i.test(this.file) &&
      (node.type === 'CallExpression' && node.callee.name === 'require' ||
      node.type === 'MemberExpression' && node.object.name === 'module' && node.property.name === 'exports')) {
      this.report(node, 'module', 'Use ES module imports and exports.');
    }
    parents.push(node);
    for(const [key, value] of Object.entries(node)) {
      if(node.shorthand && key === 'key') {
        continue;
      }
      for(const child of Array.isArray(value) ? value : [value]) {
        if(child?.type) {
          this.visit(child, parents);
        }
      }
    }
    parents.pop();
  }
}
