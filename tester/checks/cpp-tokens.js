/**
 * @file Shared lexical rules for C++ documentation and translation checks.
 * @license LGPL-3.0-or-later
 */

// Match comments and quoted tokens as a whole. The raw string delimiter is
// captured so quotes inside the body do not end the string prematurely.
export const cppToken = new RegExp([
  /\/\/(?:\\\r?\n|[^\r\n])*|\/\*[\s\S]*?\*\//,
  /(?:u8|[uUL])?R"([^()\\\s]{0,16})\([\s\S]*?\)\1"/,
  /(?:u8|[uUL])?"(?:\\(?:\r\n|[\s\S])|[^"\\\r\n])*"/,
  /\d[\da-fA-F]*(?:'[\da-fA-F]+)+/,
  /(?:u8|[uUL])?'(?:\\[^\r\n]|[^'\\\r\n])*'/,
  /[A-Za-z_]\w*|::|\S/
].map((pattern) => pattern.source).join('|'), 'gm');
