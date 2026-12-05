import { useEffect, useRef } from 'react';

export default function DiscardDialog({ prompt, onClose }) {
  const dialog = useRef(null);

  useEffect(() => {
    if (prompt && !dialog.current.open) dialog.current.showModal();
    if (!prompt && dialog.current.open) dialog.current.close();
  }, [prompt]);

  return (
    <dialog className="discard-dialog" ref={dialog} aria-labelledby="discard-title"
      onClose={onClose}>
      <h2 id="discard-title">Discard this proposed change?</h2>
      <p>Your edits in the After editor will be lost.</p>
      <div className="dialog-actions">
        <button className="button secondary" autoFocus onClick={() => dialog.current.close()}>Keep editing</button>
        <button className="button primary" onClick={() => {
          dialog.current.close();
          prompt?.();
        }}>Discard edits</button>
      </div>
    </dialog>
  );
}
