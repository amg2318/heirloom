/**
 * The rename dialog (Figma "renaming dialog", node 88:2239), used for layers
 * and canvases in place of the browser's prompt(): a title, the name field
 * and Cancel / Confirm over a dimmed page. Return confirms; Escape, Cancel
 * or tapping outside cancels.
 *
 * Resolves with the new name, or null if cancelled or left unchanged or empty.
 */
export function askForName(options: { title: string; label: string; name: string }): Promise<string | null> {
  const dialog = document.createElement('dialog');
  dialog.className = 'rename-dialog';

  const title = Object.assign(document.createElement('h2'), { textContent: options.title });
  const field = document.createElement('label');
  field.className = 'rename-field';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 80;
  input.value = options.name;
  input.enterKeyHint = 'done';
  field.append(Object.assign(document.createElement('span'), { textContent: options.label }), input);

  const cancel = button('Cancel');
  const confirm = button('Confirm');
  confirm.type = 'submit';
  const buttons = document.createElement('div');
  buttons.className = 'rename-buttons';
  buttons.append(cancel, confirm);

  // A form with method "dialog" closes the dialog on submit (Confirm or Return).
  const form = document.createElement('form');
  form.method = 'dialog';
  form.append(title, field, buttons);
  dialog.append(form);

  return new Promise((resolve) => {
    let confirmed = false;
    form.addEventListener('submit', () => (confirmed = true));
    cancel.addEventListener('click', () => dialog.close());
    // A tap on the backdrop lands on the dialog element itself, outside the form.
    dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      const name = input.value.trim();
      resolve(confirmed && name !== '' && name !== options.name ? name : null);
    });
    document.body.append(dialog);
    dialog.showModal();
    input.select();
  });
}

function button(text: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  return b;
}
