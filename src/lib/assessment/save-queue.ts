/** Serializes writes for one answer. The server must still enforce revisions. */
export class AnswerSaveQueue<T> {
  private pending: { value: T; revision: number } | undefined;
  private running = false;
  private waiters: Array<() => void> = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private revision: number;
  private failed = false;
  private readonly save: (value: T, revision: number) => Promise<void>;
  private readonly onStatus: (status: "saving" | "saved" | "failed") => void;
  private readonly delay: number;

  constructor(
    initialRevision: number,
    save: (value: T, revision: number) => Promise<void>,
    onStatus: (status: "saving" | "saved" | "failed") => void,
    delay = 500,
  ) { this.revision = initialRevision; this.save = save; this.onStatus = onStatus; this.delay = delay; }

  update(value: T) {
    this.pending = { value, revision: ++this.revision };
    this.failed = false;
    if (this.timer) clearTimeout(this.timer);
    this.onStatus("saving");
    this.timer = setTimeout(() => { this.timer = undefined; void this.flush(); }, this.delay);
  }

  async flush() {
    if (this.running || !this.pending || this.failed) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = undefined; }
    this.running = true;
    try {
      while (this.pending && !this.failed) {
        const item: { value: T; revision: number } = this.pending;
        try {
          await this.save(item.value, item.revision);
          if (this.pending?.revision === item.revision) this.pending = undefined;
        } catch {
          this.failed = true;
          this.onStatus("failed");
        }
      }
      if (!this.pending && !this.failed) {
        if (this.timer) { clearTimeout(this.timer); this.timer = undefined; }
        this.onStatus("saved");
      }
    } finally {
      this.running = false;
      this.waiters.splice(0).forEach(resolve => resolve());
    }
  }

  async drain() {
    if (this.running) await new Promise<void>(resolve => this.waiters.push(resolve));
    else await this.flush();
    return !this.hasUnsavedChanges();
  }

  retry() {
    if (!this.pending) return;
    this.failed = false;
    this.onStatus("saving");
    void this.flush();
  }

  hasUnsavedChanges() { return !!this.pending || this.running; }
}
