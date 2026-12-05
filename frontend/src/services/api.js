import axios from 'axios';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/+$/, '');
const api = axios.create({ baseURL: API_BASE_URL, timeout: 60000 });
const repoPath = id => '/repositories/' + encodeURIComponent(id);
const analysisPath = id => '/analysis/' + encodeURIComponent(id);

let workspaceToken = '';

let guestRequest;

function createGuestSession() {
  if (!guestRequest) {
    guestRequest = api.post('/auth/guest')
      .then(({ data }) => { workspaceToken = data.token; })
      .finally(() => { guestRequest = null; });
  }
  return guestRequest;
}

api.interceptors.request.use(request => {
  if (workspaceToken && request.url !== '/auth/guest') {
    request.headers.Authorization = 'Bearer ' + workspaceToken;
  }
  return request;
});

export async function openRepository(file) {
  function submit() {
    if (!file) return api.post('/repositories/demo');
    const form = new FormData();
    form.append('file', file);
    return api.post('/repositories/upload', form);
  }

  if (!workspaceToken) await createGuestSession();
  try {
    return (await submit()).data;
  } catch (error) {
    if (error.response?.status !== 401) throw error;
    await createGuestSession();
    return (await submit()).data;
  }
}

export async function closeRepository(id) {
  await api.delete(repoPath(id), { timeout: 5000 });
}

export async function getWorkspace(id) {
  const [graph, functions] = await Promise.all([
    api.get(repoPath(id) + '/graph'),
    api.get(repoPath(id) + '/functions'),
  ]);
  const symbols = Array.isArray(functions.data) ? functions.data : functions.data.functions;
  if (!Array.isArray(symbols)) throw new Error('The API did not return a function list.');
  return { graph: graph.data, functions: symbols, files: functions.data.files ?? [...new Set(symbols.map(item => item.file).filter(Boolean))] };
}

export async function getSource(id, functionId) {
  return (await api.get(repoPath(id) + '/source', { params: { function_id: functionId } })).data;
}

export async function runImpact(payload) {
  return (await api.post('/analysis/run', payload)).data;
}

export async function previewAddition(payload) {
  return (await api.post('/analysis/add/preview', payload)).data;
}

export async function runAddition(payload) {
  return (await api.post('/analysis/add', payload)).data;
}

export async function explainImpact(id) {
  return (await api.post(analysisPath(id) + '/explain', { allow_external_ai: true })).data;
}

export async function downloadReport(id) {
  const { data } = await api.get('/reports/' + encodeURIComponent(id) + '/markdown', { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'codeimpact-report.md';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function errorMessage(error) {
  if (axios.isAxiosError(error) && !error.response) {
    return error.code === 'ECONNABORTED'
      ? 'The API request timed out. Please try again.'
      : 'Cannot reach the analysis API at ' + API_BASE_URL + '. Check that it is running and allows this frontend origin.';
  }
  let body = error.response?.data;
  if (body instanceof Blob) {
    try { body = JSON.parse(await body.text()); } catch { body = null; }
  }
  const detail = body?.detail ?? body?.message;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map(item => item.msg).filter(Boolean).join(' · ') || 'The API rejected the request.';
  if (typeof detail?.message === 'string') return detail.message;
  return error.message || 'Something went wrong. Please try again.';
}


export async function askAssistant(payload, signal) {
  if (!workspaceToken) await createGuestSession();
  try {
    return (await api.post('/assistant/chat', payload, { signal })).data;
  } catch (error) {
    if (error.response?.status !== 401 || payload.analysis_id) throw error;
    await createGuestSession();
    return (await api.post('/assistant/chat', payload, { signal })).data;
  }
}
