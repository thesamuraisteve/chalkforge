import { filterCommands, type CommandItem } from '../core/commands.ts';

export class CommandPaletteModal {
  private backdrop: HTMLDivElement | null = null;
  private inputEl: HTMLInputElement | null = null;
  private listEl: HTMLDivElement | null = null;
  private commands: CommandItem[] = [];
  private filtered: CommandItem[] = [];
  private activeIdx = 0;

  constructor(private readonly root: HTMLElement) {}

  get isOpen(): boolean {
    return this.backdrop !== null;
  }

  open(commands: CommandItem[]): void {
    this.close();
    this.commands = commands;
    this.filtered = commands.slice();
    this.activeIdx = 0;

    const backdrop = document.createElement('div');
    backdrop.className = 'cf-modal-backdrop cf-cmd-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    const box = document.createElement('div');
    box.className = 'cf-cmd-modal cf-panel';

    const header = document.createElement('div');
    header.className = 'cf-cmd-input-wrap';
    header.innerHTML = `<span class="cf-cmd-icon">⌘</span>`;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cf-cmd-input';
    input.placeholder = 'Search tools, themes, templates, add-ons, exports...';
    input.addEventListener('input', () => {
      this.filtered = filterCommands(this.commands, input.value);
      this.activeIdx = 0;
      this.renderList();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (this.filtered.length > 0) {
          this.activeIdx = (this.activeIdx + 1) % this.filtered.length;
          this.renderList();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.filtered.length > 0) {
          this.activeIdx = (this.activeIdx - 1 + this.filtered.length) % this.filtered.length;
          this.renderList();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = this.filtered[this.activeIdx];
        if (chosen) {
          this.close();
          chosen.run();
        }
      }
    });
    header.appendChild(input);

    const escPill = document.createElement('span');
    escPill.className = 'cf-kbd';
    escPill.textContent = 'ESC';
    header.appendChild(escPill);

    const list = document.createElement('div');
    list.className = 'cf-cmd-list';

    const footer = document.createElement('div');
    footer.className = 'cf-cmd-footer';
    footer.innerHTML = `<span><span class="cf-kbd">↑↓</span> Navigate · <span class="cf-kbd">Enter</span> Run</span><span>ChalkForge Command Palette</span>`;

    box.appendChild(header);
    box.appendChild(list);
    box.appendChild(footer);
    backdrop.appendChild(box);
    this.root.appendChild(backdrop);

    this.backdrop = backdrop;
    this.inputEl = input;
    this.listEl = list;
    this.renderList();
    input.focus();
  }

  close(): void {
    if (this.backdrop) {
      this.backdrop.remove();
      this.backdrop = null;
      this.inputEl = null;
      this.listEl = null;
    }
  }

  private renderList(): void {
    if (!this.listEl) return;
    this.listEl.innerHTML = '';

    if (this.filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cf-cmd-empty';
      empty.textContent = 'No matching commands found.';
      this.listEl.appendChild(empty);
      return;
    }

    const visible = this.filtered.slice(0, 40);
    visible.forEach((cmd, idx) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `cf-cmd-item${idx === this.activeIdx ? ' active' : ''}`;

      const left = document.createElement('div');
      left.className = 'cf-cmd-item-left';
      const badge = document.createElement('span');
      badge.className = 'cf-cmd-cat';
      badge.textContent = cmd.category;
      const title = document.createElement('span');
      title.className = 'cf-cmd-title';
      title.textContent = cmd.title;
      left.appendChild(badge);
      left.appendChild(title);
      row.appendChild(left);

      if (cmd.shortcut) {
        const kbd = document.createElement('span');
        kbd.className = 'cf-kbd';
        kbd.textContent = cmd.shortcut;
        row.appendChild(kbd);
      }

      row.addEventListener('mouseenter', () => {
        this.activeIdx = idx;
        this.syncActiveRow();
      });
      row.addEventListener('click', () => {
        this.close();
        cmd.run();
      });
      this.listEl!.appendChild(row);
    });

    const activeEl = this.listEl.children[this.activeIdx] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: 'nearest' });
  }

  private syncActiveRow(): void {
    if (!this.listEl) return;
    Array.from(this.listEl.children).forEach((node, idx) => {
      node.classList.toggle('active', idx === this.activeIdx);
    });
  }
}
