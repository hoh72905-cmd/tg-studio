// Điểm vào để esbuild gộp CodeMirror cho website: web/vendor/codemirror.js (Xưởng mã).
// Tạo lại: npx esbuild scripts/codemirror-web-entry.mjs --bundle --format=esm --minify --outfile=web/vendor/codemirror.js
export { EditorView, basicSetup } from 'codemirror';
export { EditorState, Compartment } from '@codemirror/state';
export { keymap, Decoration } from '@codemirror/view';
export { indentWithTab } from '@codemirror/commands';
export { javascript, javascriptLanguage } from '@codemirror/lang-javascript';
export { autocompletion, completeFromList, snippetCompletion } from '@codemirror/autocomplete';
export { linter, lintGutter, setDiagnostics, forceLinting } from '@codemirror/lint';
export { oneDark } from '@codemirror/theme-one-dark';
