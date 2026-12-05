import { AudioLines, MessageSquare, Mic, Send, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import nullMascot from '../assets/null-mascot.png';
import { askAssistant, errorMessage } from '../services/api';

const overviewQuestions = ['How do I analyze a change?', 'How do I add a function?'];
const reportQuestions = ['What should I check first?', 'Which tests should I run?'];

export default function WorkspaceAssistant({ analysisId }) {
  const SpeechRecognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recognition = useRef(null);
  const activeRequest = useRef(null);
  const sendInput = useRef(null);
  const textOpener = useRef(null);
  const transcript = useRef(null);

  useEffect(() => () => {
    recognition.current?.abort();
    activeRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (open) sendInput.current?.focus();
  }, [open]);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, busy]);

  function closePanel() {
    recognition.current?.abort();
    setOpen(false);
    textOpener.current?.focus();
  }

  function showPanel() {
    setOpen(true);
    if (open) sendInput.current?.focus();
  }

  function dictate() {
    if (!SpeechRecognition) return;
    if (recognition.current) {
      recognition.current.stop();
      return;
    }

    const speech = new SpeechRecognition();
    speech.lang = document.documentElement.lang || 'en';
    speech.interimResults = false;
    speech.onresult = event => {
      const text = event.results[0]?.[0]?.transcript;
      if (text) setDraft(current => [current.trim(), text].filter(Boolean).join(' ').slice(0, 1200));
    };
    speech.onerror = event => {
      if (event.error !== 'aborted') setError('Voice input is unavailable. Check microphone access or type your question.');
    };
    speech.onend = () => {
      if (recognition.current === speech) recognition.current = null;
      setListening(false);
    };
    try {
      recognition.current = speech;
      setError('');
      speech.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setError('Voice input could not start. You can type your question.');
    }
  }

  async function submit(event) {
    event.preventDefault();
    const question = draft.trim();
    if (!consent || !question || activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    setBusy(true);
    setError('');
    try {
      const result = await askAssistant({
        question, analysis_id: analysisId ?? null, history: messages.slice(-6), allow_external_ai: true,
      }, request.signal);
      if (!request.signal.aborted) {
        setMessages(current => [...current, { role: 'user', content: question }, { role: 'assistant', content: result.reply }]);
        setDraft('');
      }
    } catch (failure) {
      if (!request.signal.aborted) setError(await errorMessage(failure));
    } finally {
      activeRequest.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="workspace-assistant">
      {open && <section className="assistant-panel" aria-labelledby="assistant-title" onKeyDown={event => {
        if (event.key === 'Escape') closePanel();
      }}>
        <header className="assistant-header">
          <div className="assistant-identity">
            <img src={nullMascot} className="assistant-header-avatar" width={24} height={36} alt="" />
            <div><h2 id="assistant-title">NULL · CodeImpact Assistant</h2>
              <p>{analysisId ? 'Current analysis attached' : 'Workspace help'}</p></div>
          </div>
          <button type="button" className="icon-button" aria-label="Close assistant" onClick={closePanel}><X size={18} /></button>
        </header>
        <div className="assistant-transcript" ref={transcript} role="log" aria-label="Assistant conversation" aria-live="polite">
          {!messages.length && <p className="muted">Ask about the workflow, affected callers, or which tests to run.</p>}
          {messages.map((message, index) => (
            <div key={index} className={'assistant-message ' + message.role}>
              <strong>{message.role === 'user' ? 'You' : 'Assistant'}</strong><p>{message.content}</p>
            </div>
          ))}
          {busy && <p role="status" className="muted">Preparing a reply…</p>}
        </div>
        {!messages.length && <div className="assistant-prompts">
          {(analysisId ? reportQuestions : overviewQuestions).map(question => (
            <button type="button" className="button secondary small" key={question}
              disabled={busy} onClick={() => { setDraft(question); sendInput.current?.focus(); }}>{question}</button>
          ))}
        </div>}
        <form className="assistant-form" onSubmit={submit}>
          <label className="assistant-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
            Allow AI to process my questions, chat history{analysisId ? ', and report details' : ''}.</label>
          <p className="assistant-voice-note muted">
            {SpeechRecognition ? 'Voice input uses your browser’s speech service. Review the transcript before sending.' : 'Voice input is unavailable in this browser. You can type your question.'}
          </p>
          <textarea ref={sendInput} aria-label="Ask CodeImpact Assistant" placeholder="Type your question" rows={2}
            value={draft} onChange={event => setDraft(event.target.value)} maxLength={1200} disabled={busy} />
          <div className="assistant-form-actions">
            {SpeechRecognition && <button type="button" className="button secondary small" onClick={dictate} disabled={busy}>
              {listening ? <Square size={15} /> : <Mic size={15} />} {listening ? 'Stop listening' : 'Dictate'}
            </button>}
            <button type="submit" className="button primary small" disabled={!consent || !draft.trim() || busy || listening}>
              <Send size={15} /> Send
            </button>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      </section>}
      <div className="assistant-launcher">
        <img src={nullMascot} className="assistant-avatar" width={60} height={90} alt="" />
        <div className="assistant-controls">
          <button type="button" ref={textOpener} aria-label="Open CodeImpact Assistant" aria-expanded={open}
            onClick={() => open ? closePanel() : showPanel()}><MessageSquare size={19} /></button>
          <button type="button" aria-label="Open assistant voice input" onClick={showPanel}><AudioLines size={19} /></button>
        </div>
      </div>
    </div>
  );
}
