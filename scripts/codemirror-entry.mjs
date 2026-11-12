// Điểm vào để esbuild gộp CodeMirror thành src/renderer/vendor/codemirror.js (xem scripts/setup.mjs).
export { EditorView, basicSetup } from 'codemirror';
export { EditorState, Compartment } from '@codemirror/state';
export { keymap } from '@codemirror/view';
export { indentWithTab } from '@codemirror/commands';
export { javascript } from '@codemirror/lang-javascript';
export { html } from '@codemirror/lang-html';
export { css } from '@codemirror/lang-css';
export { json } from '@codemirror/lang-json';
export { oneDark } from '@codemirror/theme-one-dark';
