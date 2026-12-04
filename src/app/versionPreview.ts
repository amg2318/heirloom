import type { PaintDocument } from '../document/paintDocument';
import type { VersionPreview } from '../persistence/projectSession';
import type { PreviewTile } from '../render/renderer';
import type { VersionEntry } from '../storage/format';

export interface VersionPreviewHost {
  load(version: VersionEntry): Promise<VersionPreview | null>;
  /** Show a canvas from its saved previews until its composite is built. */
  seed(canvasId: string, tiles: readonly PreviewTile[]): void;
  /** The preview started, changed or ended. */
  changed(): void;
  /** The version couldn't be loaded (null: it doesn't fit in tile memory). */
  failed(error: unknown): void;
}

/**
 * Looking at a past version on the canvas (chosen in the History panel)
 * without changing the workspace. While it is shown the app draws its
 * canvases instead of the workspace's, and painting is off. Choosing
 * another version keeps the one on screen until the new one is loaded (no
 * flash of the workspace in between); a load overtaken by a newer choice is
 * dropped.
 */
export class VersionPreviewMode {
  /** The version chosen (it may still be loading). */
  private chosen: VersionEntry | null = null;
  private loaded: VersionPreview | null = null;
  /** Counts choices, so a load that finishes after a newer choice is let go. */
  private request = 0;

  constructor(private readonly host: VersionPreviewHost) {}

  /** True while a version is chosen: painting and editing are off, even while it loads. */
  get active(): boolean {
    return this.chosen !== null;
  }

  get version(): VersionEntry | null {
    return this.chosen;
  }

  /** The version on screen (the previous choice while a new one loads). */
  get shown(): VersionEntry | null {
    return this.loaded?.version ?? null;
  }

  /** The version's canvases once loaded (null: none, or still loading). */
  get canvases(): readonly PaintDocument[] | null {
    return this.loaded?.canvases ?? null;
  }

  /** Show `version` (null: back to the workspace). */
  async show(version: VersionEntry | null): Promise<void> {
    if (version?.id === this.chosen?.id && version?.manifestId === this.chosen?.manifestId) {
      this.chosen = version; // the same version, perhaps with new notes or pin
      return;
    }
    const request = ++this.request;
    this.chosen = version;
    if (!version) {
      this.replace(null);
      return;
    }
    this.host.changed(); // painting is off from now on, though the previous view stays until the load is done
    let preview: VersionPreview | null;
    try {
      preview = await this.host.load(version);
    } catch (error) {
      if (request === this.request) this.fail(error);
      return;
    }
    if (request !== this.request) {
      preview?.release();
      return;
    }
    if (!preview) {
      this.fail(null);
      return;
    }
    for (const { canvasId, tiles } of preview.previews) if (tiles) this.host.seed(canvasId, tiles);
    this.replace(preview);
  }

  /** Show `next` instead of the version on screen, then let go of that one. */
  private replace(next: VersionPreview | null): void {
    const previous = this.loaded;
    this.loaded = next;
    this.host.changed();
    previous?.release();
  }

  private fail(error: unknown): void {
    this.chosen = null;
    this.replace(null);
    this.host.failed(error);
  }
}
