import { versionNote } from '../persistence/versions';
import type { VersionEntry } from '../storage/format';

/**
 * The History menu (Figma "drawing page (history menu)", node 88:942): the
 * open project's versions, newest first, each a card with a thumbnail of the
 * workspace, when it was saved and how. "Save" makes a manual version of the
 * current state (also ⌘S). Selecting a card shows that version on the canvas
 * and opens it: its notes, Restore, Pin and Delete (which asks again).
 */
export interface HistoryActions {
  saveVersion(): void;
  /** Absent: no Restore button. */
  restore?(version: VersionEntry): void;
  setNote(version: VersionEntry, note: string): void;
  pin(version: VersionEntry, pinned: boolean): void;
  remove(version: VersionEntry): void;
  thumbnail(version: VersionEntry): Promise<Uint8Array | null>;
  /** The selected version changed: show it on the canvas (null: show the current state again). */
  preview(version: VersionEntry | null): void;
}

export class HistoryPanel {
  readonly element = document.createElement('aside');
  private readonly list = document.createElement('ol');
  private versions: readonly VersionEntry[] = [];
  private selectedId: string | null = null;
  private confirmingDelete = false;
  /** Thumbnail object URLs by file name (thumbnails never change, so they are cached). */
  private readonly images = new Map<string, Promise<string | null>>();

  constructor(private readonly actions: HistoryActions) {
    this.element.className = 'history panel menu';
    this.element.hidden = true;
    const header = document.createElement('header');
    const title = Object.assign(document.createElement('h2'), { textContent: 'History' });
    header.append(title, button('Save', actions.saveVersion, 'Save a version of the project as it is now (⌘S)'));
    const empty = Object.assign(document.createElement('p'), {
      className: 'history-empty',
      textContent: 'No versions yet. Save one with “Save” or ⌘S; automatic versions appear as you work.',
    });
    this.element.append(header, this.list, empty);
  }

  get visible(): boolean {
    return !this.element.hidden;
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
    if (visible) this.render();
    else this.select(null); // closing goes back to the current state
  }

  /** Collapse the selected version (back to the current state). */
  deselect(): void {
    this.select(null);
    if (this.visible) this.render();
  }

  setVersions(versions: readonly VersionEntry[]): void {
    this.versions = [...versions].sort((a, b) => b.createdAt - a.createdAt);
    const selected = this.versions.find((v) => v.id === this.selectedId) ?? null;
    if (!selected) this.select(null); // deleted
    else this.actions.preview(selected); // renamed or pinned: still the same state
    if (this.visible) this.render();
  }

  private select(id: string | null): void {
    this.confirmingDelete = false;
    if (id === this.selectedId) return;
    this.selectedId = id;
    this.actions.preview(this.versions.find((v) => v.id === id) ?? null);
  }

  private render(): void {
    this.list.replaceChildren(...this.versions.map((v) => this.row(v)));
    (this.element.querySelector('.history-empty') as HTMLElement).hidden = this.versions.length > 0;
  }

  private row(v: VersionEntry): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'version-row';
    li.classList.toggle('active', v.id === this.selectedId);

    const summary = document.createElement('div');
    summary.className = 'version-summary';
    const img = document.createElement('img');
    img.alt = '';
    if (v.thumbnail) void this.imageUrl(v).then((url) => url && (img.src = url));
    const text = document.createElement('div');
    const name = Object.assign(document.createElement('div'), { className: 'version-name', textContent: savedAt(v.createdAt) });
    const meta = Object.assign(document.createElement('div'), {
      className: 'version-meta',
      textContent: [v.kind === 'auto' ? 'Automatic' : 'Manual', v.pinned ? 'Pinned' : null].filter(Boolean).join(' · '),
    });
    text.append(name, meta);
    summary.append(img, text);
    summary.addEventListener('click', () => {
      this.select(this.selectedId === v.id ? null : v.id);
      this.render();
    });
    li.append(summary);
    if (v.id === this.selectedId) li.append(this.details(v));
    return li;
  }

  private details(v: VersionEntry): HTMLElement {
    const box = document.createElement('div');
    box.className = 'version-details';
    const notes = document.createElement('label');
    notes.className = 'version-notes';
    const noteInput = document.createElement('input');
    noteInput.type = 'text';
    noteInput.value = versionNote(v);
    noteInput.placeholder = 'Add a note';
    noteInput.addEventListener('change', () => {
      const note = noteInput.value.trim();
      if (note !== versionNote(v)) this.actions.setNote(v, note);
    });
    notes.append(Object.assign(document.createElement('span'), { textContent: 'Notes' }), noteInput);
    const row = document.createElement('div');
    row.className = 'version-actions';
    const restore = this.actions.restore;
    if (restore) {
      const run = (): void => {
        this.deselect(); // the restored state becomes the current one
        restore(v);
      };
      row.append(button('Restore', run, 'Make this version the working copy (the current state is kept as a version first)'));
    }
    row.append(
      button(v.pinned ? 'Unpin' : 'Pin', () => this.actions.pin(v, !v.pinned), v.pinned ? 'Let retention remove it' : 'Always keep this version'),
    );
    const remove = this.confirmingDelete
      ? button('Delete for good', () => this.actions.remove(v), 'Delete this version: this cannot be undone')
      : button('Delete version', () => {
          this.confirmingDelete = true;
          this.render();
        }, 'Delete this version');
    remove.classList.add('version-delete');
    if (this.confirmingDelete) remove.classList.add('danger');
    box.append(notes, row, remove);
    return box;
  }

  private imageUrl(v: VersionEntry): Promise<string | null> {
    const name = v.thumbnail!;
    let url = this.images.get(name);
    if (!url) {
      url = this.actions
        .thumbnail(v)
        .then((bytes) => (bytes ? URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' })) : null))
        .catch(() => null);
      this.images.set(name, url);
    }
    return url;
  }
}

/** "Saved Dec 2, 2026, 4:47 PM" */
function savedAt(time: number): string {
  return `Saved ${new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
}

function button(text: string, onClick: () => void, title: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.addEventListener('click', onClick);
  return b;
}
