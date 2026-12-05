import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/editor/editor.all.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

export default function Monaco({ label, code, readOnly, onChange, theme }) {
  return <Editor height="248px" language="python" theme={theme === 'light' ? 'vs' : 'vs-dark'} value={code}
    onChange={onChange}
    options={{ automaticLayout: true, readOnly, ariaLabel: label + ' Python source',
      minimap: { enabled: false }, scrollBeyondLastLine: false, tabSize: 4,
      fontSize: 13, wordWrap: 'on', padding: { top: 12 } }} />;
}
