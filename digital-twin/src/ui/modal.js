// In-page dialogs (window.confirm/prompt are unavailable inside some viewers), toasts and file export.
import { esc } from '../util.js';

const root = () => document.getElementById('modalRoot');

/**
 * Open a modal. `body` is an HTML string; `actions` = [{label, kind, onClick(close, el) -> false to keep open}].
 * Returns { el, close }.
 */
export function openModal({ title, body, actions = [], wide = false, onOpen }) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}" style="${wide ? 'width:min(860px,100%)' : ''}">
      <div class="modal-h"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-x aria-label="Close">✕</button></div>
      <div class="modal-b">${body}</div>
      ${actions.length ? `<div class="modal-f">${actions.map((a, i) => `<button type="button" class="btn ${a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : ''}" data-a="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}
    </div>`;
  const prevFocus = document.activeElement;
  const close = () => {
    back.remove();
    document.removeEventListener('keydown', onKey);
    prevFocus?.focus?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  back.addEventListener('pointerdown', (e) => {
    if (e.target === back) back.dataset.down = '1';
  });
  back.addEventListener('click', (e) => {
    if (e.target === back && back.dataset.down) close();
    back.dataset.down = '';
  });
  back.querySelector('[data-x]').addEventListener('click', close);
  back.querySelectorAll('[data-a]').forEach((b) =>
    b.addEventListener('click', () => {
      const a = actions[+b.dataset.a];
      const keep = a.onClick?.(close, back);
      if (keep !== false) close();
    }),
  );
  document.addEventListener('keydown', onKey);
  root().appendChild(back);
  onOpen?.(back);
  const first = back.querySelector('input, select, textarea, button.btn-primary');
  setTimeout(() => first?.focus(), 30);
  return { el: back, close };
}

/** In-page confirmation. */
export function confirmBox(title, message, confirmLabel = 'Confirm', danger = true) {
  return new Promise((resolve) => {
    openModal({
      title,
      body: `<p style="margin:0">${message}</p>`,
      actions: [
        { label: 'Cancel', onClick: () => resolve(false) },
        { label: confirmLabel, kind: danger ? 'danger' : 'primary', onClick: () => resolve(true) },
      ],
    });
  });
}

let toastT = 0;
export function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), ms);
}

/**
 * Offer a file to the user. Order of attempts:
 *  1. the Claude artifact viewer's downloads capability (when hosted there),
 *  2. a normal browser download (standalone file),
 *  3. a dialog with the text and a Copy button.
 */
export async function offerFile(filename, text, mime = 'application/json') {
  try {
    if (window.claude?.use) {
      const dl = await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 1500))]);
      if (dl) {
        try {
          await dl.save({ filename, data: text });
          toast(`Saved ${filename}`);
          return true;
        } catch (e) {
          if (e?.code === 'declined') return false;
        }
      }
    }
  } catch {
    /* fall through */
  }
  const inFrame = window.top !== window.self;
  if (!inFrame) {
    try {
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(`Downloaded ${filename}`);
      return true;
    } catch {
      /* fall through */
    }
  }
  showText(filename, text);
  return false;
}

export function showText(filename, text) {
  openModal({
    title: `Copy ${filename}`,
    wide: true,
    body: `<p class="muted" style="margin:0">Downloads are blocked here. Copy the content and save it as <code>${esc(filename)}</code>.</p>
      <textarea class="input mono" id="copyArea" rows="14" readonly>${esc(text)}</textarea>`,
    actions: [
      {
        label: 'Copy to clipboard',
        kind: 'primary',
        onClick: (close, el) => {
          const ta = el.querySelector('#copyArea');
          navigator.clipboard?.writeText(text).then(
            () => toast('Copied'),
            () => {
              ta.select();
              toast('Select all and copy manually');
            },
          );
          return false;
        },
      },
      { label: 'Close' },
    ],
  });
}
