import { ArrowDown, Braces, FlaskConical, GitBranch, ReceiptText, ShoppingCart } from 'lucide-react';

const previewNotes = [
  'Example change: increase the shop discount from 10% to 20%.',
  'Checkout and receipts both use the updated price.',
  'Run the checkout total test to verify the new discount.',
];

function Node({ icon: Icon, name, caption, active }) {
  return (
    <div className={'preview-node' + (active ? ' preview-node-active' : '')}>
      <span className="preview-node-icon"><Icon size={17} /></span>
      <div><code>{name}</code><small>{caption}</small></div>
    </div>
  );
}

export default function ImpactPreview({ stage }) {
  return (
    <section className="impact-preview" aria-labelledby="impact-preview-title">
      <header className="preview-header">
        <h2 id="impact-preview-title"><GitBranch size={16} /> Impact preview</h2>
        <span className="preview-example">Shop discount example</span>
      </header>
      <div className="preview-viewport">
        <div className="preview-grid" aria-hidden="true" />
        <div className="preview-flow">
          <Node icon={Braces} name="discounted_price()" caption="Proposed edit" active />
          <div className={'preview-connector' + (stage >= 1 ? ' is-active' : '')}><ArrowDown size={16} /></div>
          <Node icon={ShoppingCart} name="checkout()" caption="Uses the discounted price" active={stage >= 1} />
          <div className={'preview-split' + (stage >= 1 ? ' is-active' : '')} aria-hidden="true">
            <span /><span className={stage === 2 ? 'test-link-active' : ''} />
          </div>
          <div className="preview-callers">
            <Node icon={ReceiptText} name="receipt()" caption="Shows the checkout total" active={stage >= 1} />
            <Node icon={FlaskConical} name="test_checkout_total()" caption="Checks the checkout total" active={stage === 2} />
          </div>
        </div>
      </div>
      <footer className="preview-footer">
        <p className="preview-caption">{previewNotes[stage]}</p>
      </footer>
    </section>
  );
}
