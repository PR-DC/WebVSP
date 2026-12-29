/**
 * @file Scans native WebVSP implementations for Doxygen documentation.
 * @author Milos Petrasinovic <mpetrasinovic@pr-dc.com>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 */

// Skip preprocessor directives and quoted text when tracking C++ declaration boundaries.
const cpp_token = new RegExp([
  /^[ \t]*#(?:[^\\\r\n]|\\[^\r\n]|\\\r?\n)*/,
  /\/\/[^\r\n]*|\/\*[\s\S]*?\*\//,
  /(?:u8|[uUL])?R"([^()\\\s]{0,16})\([\s\S]*?\)\1"/,
  /(?:u8|[uUL])?"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/,
  /[A-Za-z_]\w*|::|\S/,
].map(pattern => pattern.source).join('|'), 'gm');

/**
 * Adapts Positron's native documentation scanner to WebVSP's C++ and Emscripten bindings.
 */
export class WEBVSP_CPP_DOCUMENTATION {

  /**
   * Checks native documentation for both the build gate and the source style report.
   * @param {string} source C++ file contents.
   * @param {(line: number, rule: string, message: string) => void} reportIssue Diagnostic sink.
   * @param {(line: number, name: string) => void} [reportFree] Optional namespace function check.
   * @returns {object[]} Parsed definitions with one-based source lines.
   */
  static check(source, reportIssue, reportFree) {
    const header = /^\s*\/\*\*[\s\S]*?\*\//.exec(source)?.[0] ?? '';
    if(!/^\s*\* @file\s+\S/m.test(header) || !/^\s*\* @author\s+\S/m.test(header)) {
      reportIssue(1, 'file-header', 'Needs a file description and author credit.');
    }
    const entries = WEBVSP_CPP_DOCUMENTATION.implementations(source, reportFree);
    for(const { line, name, comment, args = [], templates = [], returns } of entries) {
      const report = (issue) => reportIssue(line, 'native-doc', name + ' ' + issue);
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
    return entries;
  }

  /**
   * Skips leading template parameter lists to locate the declaration proper.
   *
   * @param {object[]} tokens - C++ declaration tokens.
   * @returns {object[]} Tokens after the template prefix.
   */
  static withoutTemplates(tokens) {
    let begin = 0;
    while(tokens[begin]?.text === 'template' && tokens[begin + 1]?.text === '<') {
      let depth = 1;
      begin += 2;
      for(; depth && begin < tokens.length; begin++) {
        if(tokens[begin].text === '<') depth++;
        if(tokens[begin].text === '>') depth--;
      }
    }
    return tokens.slice(begin);
  }

  /**
   * Recognizes a callable signature and extracts its parameter and result requirements.
   *
   * @param {object[]} tokens - Declaration tokens without the template prefix.
   * @param {string} [record] - Name of the enclosing class or struct.
   * @returns {object | undefined} Signature details for a recognized function or member.
   */
  static method(tokens, record) {
    let angle = 0;
    let bracket = 0;
    for(let index = 0; index < tokens.length; index++) {
      const word = tokens[index].text;
      if(word === '[') bracket++;
      if(word === ']') bracket--;
      if(bracket) continue;
      const before = tokens[index - 1]?.text;
      if(word === '<' && before !== 'operator') angle++;
      if(word === '>' && angle) angle--;
      if(word !== '(' || angle) continue;

      let end = index + 1;
      let depth = 1;
      for(; depth && end < tokens.length; end++) {
        if(tokens[end].text === '(') depth++;
        if(tokens[end].text === ')') depth--;
      }
      if(depth) return;

      const operator = tokens.slice(0, index).findLastIndex(token => token.text === 'operator');
      const name_index = operator >= 0 ? operator : index - (tokens[index - 2]?.text === '~' ? 2 : 1);
      const qualified = tokens[name_index - 1]?.text === '::';
      if(operator >= 0 && before === 'operator' && end === index + 2 && tokens[end]?.text === '(') {
        index = end - 1;
        continue;
      }
      if((operator >= 0 || /^[A-Za-z_]\w*$/.test(before ?? '')) &&
          !['decltype', 'static_assert', 'alignas', 'requires', 'if', 'while', 'switch', 'for', 'noexcept'].includes(before)) {
        const previous = tokens[name_index - 2]?.text;
        const name = tokens.slice(name_index, index).map(token => token.text).join('');
        const owner = qualified ? previous : record;
        let qualifier = name_index;
        while(tokens[qualifier - 1]?.text === '::' && /^[A-Za-z_]\w*$/.test(tokens[qualifier - 2]?.text ?? '')) {
          qualifier -= 2;
        }
        const prefix = tokens.slice(0, qualifier).map(token => token.text);
        if(prefix.some(word => ['=', 'using', 'return', 'throw', 'friend', 'typedef'].includes(word))) return;
        if(!owner && !prefix.length) return;
        const suffix = tokens.slice(end).map(token => token.text);
        const trailing = suffix.findIndex((word, index) => word === '-' && suffix[index + 1] === '>');
        const return_type = trailing < 0 ? prefix : suffix.slice(trailing + 2);
        const returns_void = return_type.includes('void') && !return_type.includes('<') && !return_type.includes('*');
        const returns = name !== owner && name !== `~${owner}` && !returns_void;
        return { name: owner ? `${owner}::${name}` : name, end, returns,
          deduced: prefix.at(-1) === 'auto' && (trailing < 0 || suffix[trailing + 2] === 'decltype'),
          args: WEBVSP_CPP_DOCUMENTATION.parameterNames(tokens.slice(index + 1, end - 1)) };
      }
      index = end - 1;
    }
  }

  /**
   * Extract the names in a C++ value or template parameter list.
   * @param {object[]} tokens - Tokens inside the parameter list.
   * @returns {string[]} Named parameters in declaration order.
   */
  static parameterNames(tokens) {
    const delimiters = new Map([['(', ')'], ['[', ']'], ['{', '}'], ['<', '>']]);
    const parts = [];
    let part = [];
    const levels = [];
    for(const { text } of [...tokens, { text: ',' }]) {
      if(text === ',' && levels.length === 0) {
        parts.push(part);
        part = [];
        continue;
      }
      if(delimiters.has(text)) levels.push(delimiters.get(text));
      if(text === levels.at(-1)) levels.pop();
      part.push(text);
    }
    return parts.flatMap(words => {
      const assignment = words.indexOf('=');
      const text = (assignment < 0 ? words : words.slice(0, assignment)).join(' ');
      const pointer = /\(\s*(?:[\w: ]+::\s*)?(?:\*|&)\s*(\w+)\s*\)/.exec(text);
      const direct = /\b([A-Za-z_]\w*)\s*(?:\[.*\])?$/.exec(text);
      if(pointer) return [pointer[1]];
      if(!direct || /^(?:const|volatile|signed|unsigned|short|long|int|void)$/.test(direct[1])) return [];
      const type = text.slice(0, direct.index).trim().replace(/^(?:(?:const|volatile)\b\s*)+/, '');
      return type && !type.endsWith('::') ? [direct[1]] : [];
    });
  }

  /**
   * Finds the standalone comment immediately preceding a declaration.
   *
   * @param {string} source - Source text.
   * @param {object[]} comments - Comment tokens in source order.
   * @param {number} start - Character offset of the declaration.
   * @returns {string} The adjacent comment, or an empty string.
   */
  static precedingComment(source, comments, start) {
    const previous = comments.findLast(comment => comment.end <= start);
    if(!previous || !/^[ \t\r]*(?:\n[ \t\r]*){0,2}$/.test(source.slice(previous.end, start))) return '';
    const line = source.lastIndexOf('\n', previous.start - 1) + 1;
    return !source.slice(line, previous.start).trim() ? previous.text : '';
  }

  /**
   * Look for a value returned by a definition whose return type is deduced.
   * @param {object[]} tokens - The file's noncomment tokens.
   * @param {number} start - Index of the function's opening brace.
   * @returns {boolean} Whether the definition returns a value.
   */
  static hasReturnValue(tokens, start) {
    let depth = 1;
    for(let index = start + 1; index < tokens.length && depth; index++) {
      const word = tokens[index].text;
      if(word === '{') depth++;
      if(word === '}') depth--;
      if(word === 'return' && tokens[index + 1]?.text !== ';') return true;
    }
    return false;
  }

  /**
   * Identifies native records and function implementations that own documentation.
   * @param {string} source - Text of a C++ source file.
   * @param {(line: number, name: string) => void} [reportFree] Report free declarations as well as definitions.
   * @returns {object[]} Declarations with their signature and nearest comment.
   */
  static implementations(source, reportFree) {
    const tokens = [];
    const comments = [];
    const entries = [];
    const namespaces = new Set();
    for(const match of source.matchAll(cpp_token)) {
      const [text] = match;
      if(/^#/.test(text.trimStart())) continue;
      const token = { text, start: match.index, end: match.index + text.length };
      (text.startsWith('//') || text.startsWith('/*') ? comments : tokens).push(token);
    }

    const scopes = [{ kind: 'namespace', start: 0, paren: 0, bracket: 0 }];

    /**
     * Records the declaration location, signature, and adjacent documentation.
     *
     * @param {object[]} header - Tokens forming the declaration.
     * @param {string} name - Declaration name.
     * @param {object} [signature] - Parameter and return details for a callable.
     */
    const add = (header, name, signature) => {
      const start = header[0].start;
      const line = source.slice(0, start).split('\n').length;
      entries.push({ line, name, ...signature, comment: WEBVSP_CPP_DOCUMENTATION.precedingComment(source, comments, start) });
    };
    for(const [index, token] of tokens.entries()) {
      const scope = scopes.at(-1);
      const value = token.text;
      if(value === '(') scope.paren++;
      if(value === ')') scope.paren--;
      if(value === '[') scope.bracket++;
      if(value === ']') scope.bracket--;
      if(value === '}') {
        if(scopes.length > 1 && scopes.pop().kind !== 'initializer') scopes.at(-1).start = index + 1;
        continue;
      }
      if(value === '{' && scope.kind === 'bindings') {
        const header = tokens.slice(scope.start, index);
        const prefix = header.slice(0, 10).map(({ text }) => text);
        if(prefix[0] === 'emscripten' && prefix[2] === 'function' && prefix[6] === '+'
            && prefix[7] === '[' && prefix[8] === ']' && prefix[9] === '(') {
          const name = JSON.parse(prefix[4]);
          add(header, name, {
            args: WEBVSP_CPP_DOCUMENTATION.parameterNames(header.slice(10, -1)),
            returns: WEBVSP_CPP_DOCUMENTATION.hasReturnValue(tokens, index)
          });
        }
        scopes.push({ kind: 'initializer', start: index + 1, paren: 0, bracket: 0 });
      } else if(value === '{' && (scope.paren || scope.bracket || scope.kind === 'initializer')) {
        scopes.push({ kind: 'initializer', start: index + 1, paren: 0, bracket: 0 });
      } else if(value === '{' || (value === ';' && !scope.paren && !scope.bracket)) {
        const header = tokens.slice(scope.start, index);
        const declaration = WEBVSP_CPP_DOCUMENTATION.withoutTemplates(header);
        const first = declaration[0]?.text;
        let kind = 'block';
        let record;
        if(value === '{' && first === 'EMSCRIPTEN_BINDINGS') {
          kind = 'bindings';
          add(header, first);
        } else if(value === ';' && scope.kind === 'bindings') {
          scope.start = index + 1;
        } else if(value === '{' && ['class', 'struct', 'union'].includes(first) && /^[A-Za-z_]\w*$/.test(declaration[1]?.text ?? '') &&
            (declaration.length === 2 || ['final', ':', '<', '::'].includes(declaration[2].text))) {
          kind = 'record';
          record = declaration[2]?.text === '::' ? declaration[3].text : declaration[1].text;
          add(header, record);
        } else if(value === '{' && (first === 'namespace' || declaration[1]?.text === 'namespace')) {
          kind = 'namespace';
          for(const token of declaration.slice(first === 'namespace' ? 1 : 2)) {
            if(token.text !== '::') {
              namespaces.add(token.text);
            }
          }
        } else if(value === '{' && first === 'extern' && declaration.length === 2 &&
          /^"C(?:\+\+)?"$/.test(declaration[1]?.text ?? '')) {
          kind = 'namespace';
        } else if(scope.kind === 'record' || scope.kind === 'namespace') {
          const member = WEBVSP_CPP_DOCUMENTATION.method(declaration, scope.record);
          if(member) {
            if(reportFree && scope.kind === 'namespace' && (!member.name.includes('::') ||
              namespaces.has(member.name.split('::')[0]))) {
              reportFree(source.slice(0, header[0].start).split('\n').length, member.name);
            }
            const suffix = declaration.slice(member.end);
            if(value === '{' && suffix.some(item => item.text === ':') && /^[A-Za-z_]\w*$/.test(suffix.at(-1).text)) {
              kind = 'initializer';
            } else if(value === '{' || (suffix.at(-2)?.text === '=' && suffix.at(-1)?.text === 'default')) {
              kind = 'function';
              const template = header.slice(0, header.length - declaration.length);
              const returns = member.deduced && value === '{' ? WEBVSP_CPP_DOCUMENTATION.hasReturnValue(tokens, index) : member.returns;
              add(header, member.name, { ...member, returns,
                templates: WEBVSP_CPP_DOCUMENTATION.parameterNames(template.slice(2, -1)) });
            }
          }
        }
        if(value === '{') scopes.push({ kind, start: index + 1, paren: 0, bracket: 0, record });
        else scope.start = index + 1;
      } else if(value === ':' && scope.kind === 'record' && ['public', 'protected', 'private'].includes(tokens[index - 1]?.text)) {
        scope.start = index + 1;
      }
    }
    return entries;
  }
}
