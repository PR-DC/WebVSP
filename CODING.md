1. Follow this repository's established coding style, comment style, file naming, and folder architecture.
2. Use ES modules for application JavaScript. Electron's sandboxed preload uses CommonJS.
3. Keep every stateful subsystem connected to and reachable from the global application graph.
4. Inline trivial single-use behavior instead of creating one-line wrapper methods.
5. Expose automation and AI hooks that are at least as capable as the GUI, and route both through the same public application controllers.
6. Keep functions owned by the appropriate class; do not add free-standing functions.
7. Document every JavaScript class member with JSDoc.
8. Include an author credit in each C++ file header. Put a Doxygen description beside each class and function definition in its header or source file. Describe each parameter, template parameter, and non-void result, including units and coordinate conventions where they matter.
9. Test behavior through external boundaries with overridable dependencies instead of testing private core implementation details.
