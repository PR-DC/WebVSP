# WebVSP agent guidance

WebVSP is a parametric geometry editor for aircraft concept sketching. The desktop and browser builds run the same JavaScript renderer modules. C++ generates geometry through WebAssembly, and Three.js renders it.

## JavaScript and documentation

- Write native JavaScript with ES modules, explicit relative file extensions, two-space indentation, single quotes, and semicolons. Follow nearby formatting for control statements such as `if(...)` and `for(...)`. Electron's sandboxed preload uses CommonJS.
- Keep existing source file headers. Give feature controllers descriptive names with the `WEBVSP_` prefix and use lowercase, hyphenated module filenames.
- Document class members with JSDoc. Describe behavior, input and output types, units, defaults, ranges, and side effects where they matter. Put data shape documentation in `@typedef` and `@property` blocks. Describe constraints in the comments closest to the code that enforces them.
- Use comments to explain geometry conventions, non-obvious dependencies, and deliberate compatibility behavior. Give C++ files an author credit and document each record and callable where it is defined with a Doxygen description, `@param`, `@tparam`, and `@return` tags as applicable. Keep Emscripten bindings separate from C++ kernels and preserve parameter order, floating-point precision, and triangle winding when migrating a generator.
- Keep feature behavior in its owning controller. Inline trivial single-use work and use shared geometry rules for editor, CLI, and automation callers. Attach stateful renderer controllers to the application graph.

## Projects, builds, and tests

- Treat `.wvsp` files as versioned JSON. Preserve the ability to load historical projects when changing serialization. Document saved fields, units, and constraints in the model JSDoc. Run `npm run build:model-schema` to update the JSON Schema and property reference.
- Put host file I/O, command-line handling, and Electron window management in the desktop host. Keep mesh generation and camera behavior in their existing geometry and scene modules.
- Add user-visible editor text to the translation dictionaries in `src/renderer/i18n`. Use `npm run check:translations` when editing them.
- Use `npm test` for the Electron GUI suite and `npm run test:web` for browser-only controls. Drive geometry changes through rendered controls and compare the resulting mesh or saved project. Use `npm run build` or `npm run build:web` for distribution output, and verify CLI previews with the compiled WASM modules.
- Exercise user-facing entry points and use existing injectable boundaries where useful. Keep generated output, local settings, and temporary files out of commits. This guidance belongs in the public source repository and stays outside the application distributions.
