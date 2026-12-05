import { useRef, useState } from 'react';
import { closeRepository, downloadReport, errorMessage, explainImpact, getSource, getWorkspace, openRepository, previewAddition, runAddition, runImpact } from '../services/api';

export function useAnalysis() {
  const [workspace, setWorkspace] = useState(null);
  const [selection, setSelection] = useState(null);
  const [after, setAfter] = useState('');
  const [additionPreview, setAdditionPreview] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const active = useRef(false);

  async function perform(label, action) {
    if (active.current) return;
    active.current = true;
    setBusy(label);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(await errorMessage(failure));
    } finally {
      active.current = false;
      setBusy('');
    }
  }

  function reset() {
    if (active.current) return;
    return perform('Closing repository', async () => {
      try {
        await closeRepository(workspace.repository.repository_id);
      } finally {
        setWorkspace(null);
        setSelection(null);
        setAdditionPreview(null);
        setAfter('');
        setAnalysis(null);
      }
    });
  }

  function open(file) {
    return perform('Loading repository', async () => {
      if (file && !/\.zip$/i.test(file.name)) throw new Error('Choose a ZIP archive.');
      if (file && file.size > 10 * 1024 * 1024) throw new Error('Choose a ZIP archive up to 10 MB.');
      const repository = await openRepository(file);
      try {
        const data = await getWorkspace(repository.repository_id);
        setWorkspace({ repository, ...data });
      } catch (failure) {
        await closeRepository(repository.repository_id).catch(() => {});
        throw failure;
      }
    });
  }

  function select(id) {
    return perform('Loading source', async () => {
      const source = id ? await getSource(workspace.repository.repository_id, id) : null;
      setSelection(source);
      setAdditionPreview(null);
      setAfter(source?.source ?? '');
      setAnalysis(null);
    });
  }

  function startAddition() {
    if (active.current) return;
    setSelection({ addition: true, file: '', source: '' });
    setAdditionPreview(null);
    setAfter('');
    setAnalysis(null);
    setError('');
  }

  function setAdditionFile(file) {
    setSelection(current => ({ ...current, file }));
    setAdditionPreview(null);
    setError('');
    setAnalysis(null);
  }

  function edit(value) {
    setAfter(value ?? '');
    setAdditionPreview(null);
    setError('');
    setAnalysis(null);
  }

  function additionPayload() {
    return {
      repository_id: workspace.repository.repository_id,
      file: selection.file.trim(),
      after_code: after,
    };
  }

  function stageAddition() {
    return perform('Preparing file preview', async () => {
      setAdditionPreview(await previewAddition(additionPayload()));
    });
  }

  function run() {
    if (selection?.addition && !additionPreview) return;

    return perform('Analyzing change', async () => {
      if (selection.addition) {
        setAnalysis(await runAddition(additionPayload()));
        return;
      }
      const result = await runImpact({
        repository_id: workspace.repository.repository_id,
        function_id: selection.function_id,
        before_code: selection.source,
        after_code: after,
        include_ai: false,
      });
      setAnalysis(result);
    });
  }

  function explain() {
    return perform('Generating explanation', async () => {
      const explanation = await explainImpact(analysis.analysis_id);
      setAnalysis({ ...analysis, ...explanation });
    });
  }

  return { workspace, selection, after, additionPreview, stageAddition, analysis, busy, error, reset, open, select, startAddition, setAdditionFile, edit, run, explain,
    exportReport: () => perform('Downloading report', () => downloadReport(analysis.analysis_id)) };
}
