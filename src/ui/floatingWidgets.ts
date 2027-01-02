import { evaluateCalculatorExpression, type AngleMode } from '../core/addons.ts';

export interface FloatingWidgetsCallbacks {
  onPlotExpression: (expr: string) => void;
  onStampPollChart: (question: string, counts: Record<'A' | 'B' | 'C' | 'D', number>) => void;
  onToast: (msg: string) => void;
}

function makeDraggableWidget(widget: HTMLDivElement, handle: HTMLElement, stage: HTMLElement): void {
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;
  let dragging = false;

  handle.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    e.stopPropagation();
    dragging = true;
    handle.setPointerCapture(e.pointerId);
    const stageRect = stage.getBoundingClientRect();
    const wRect = widget.getBoundingClientRect();
    origLeft = wRect.left - stageRect.left;
    origTop = wRect.top - stageRect.top;
    widget.style.left = `${origLeft}px`;
    widget.style.top = `${origTop}px`;
    widget.style.right = 'auto';
    widget.style.bottom = 'auto';
    startX = e.clientX;
    startY = e.clientY;
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const maxL = Math.max(0, stage.clientWidth - widget.offsetWidth - 8);
    const maxT = Math.max(0, stage.clientHeight - widget.offsetHeight - 8);
    widget.style.left = `${Math.max(8, Math.min(maxL, origLeft + dx))}px`;
    widget.style.top = `${Math.max(8, Math.min(maxT, origTop + dy))}px`;
  });

  handle.addEventListener('pointerup', (e) => {
    if (dragging) {
      dragging = false;
      if (handle.hasPointerCapture(e.pointerId)) {
        handle.releasePointerCapture(e.pointerId);
      }
    }
  });
}

function playGentleChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880]; // D5 -> A5 pleasant classroom chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.18;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.68);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    // ignore Web Audio restrictions
  }
}

export class FloatingWidgetsManager {
  private calcEl: HTMLDivElement | null = null;
  private timerEl: HTMLDivElement | null = null;
  private pollEl: HTMLDivElement | null = null;

  // Timer state
  private timerInterval: number | null = null;
  private timerMode: 'countdown' | 'stopwatch' = 'countdown';
  private timerRunning = false;
  private timerDurationSec = 180;
  private timerRemainingSec = 180;
  private stopwatchSec = 0;

  // Poll state
  private pollQuestion = 'Exit Ticket: Which answer is right?';
  private pollCounts: Record<'A' | 'B' | 'C' | 'D', number> = { A: 0, B: 0, C: 0, D: 0 };

  // Calc state
  private calcAngleMode: AngleMode = 'rad';
  private calcLastAns = 0;
  private calcHistory: string[] = [];

  constructor(
    private readonly stage: HTMLElement,
    private readonly cb: FloatingWidgetsCallbacks
  ) {}

  toggleWidget(id: 'scientific-calculator' | 'classroom-timer' | 'live-poll'): void {
    if (id === 'scientific-calculator') {
      if (this.calcEl) this.closeCalculator();
      else this.openCalculator();
    } else if (id === 'classroom-timer') {
      if (this.timerEl) this.closeTimer();
      else this.openTimer();
    } else if (id === 'live-poll') {
      if (this.pollEl) this.closePoll();
      else this.openPoll();
    }
  }

  closeWidget(id: 'scientific-calculator' | 'classroom-timer' | 'live-poll'): void {
    if (id === 'scientific-calculator') this.closeCalculator();
    else if (id === 'classroom-timer') this.closeTimer();
    else if (id === 'live-poll') this.closePoll();
  }

  // --------------------------------------------------------------------------
  // 1. Scientific & Graphing Calculator Widget
  // --------------------------------------------------------------------------
  openCalculator(): void {
    if (this.calcEl) return;
    const el = document.createElement('div');
    el.className = 'cf-float-widget cf-calc-widget cf-panel';
    el.style.left = '16px';
    el.style.top = '16px';

    const head = document.createElement('div');
    head.className = 'cf-float-head';
    head.innerHTML = `<span>🧮 Scientific Calculator</span>`;

    const headRight = document.createElement('div');
    headRight.style.display = 'flex';
    headRight.style.gap = '4px';

    const modeBtn = document.createElement('button');
    modeBtn.type = 'button';
    modeBtn.className = 'cf-btn';
    modeBtn.style.padding = '2px 6px';
    modeBtn.style.fontSize = '10.5px';
    modeBtn.textContent = this.calcAngleMode.toUpperCase();
    modeBtn.addEventListener('click', () => {
      this.calcAngleMode = this.calcAngleMode === 'rad' ? 'deg' : 'rad';
      modeBtn.textContent = this.calcAngleMode.toUpperCase();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cf-btn';
    closeBtn.style.padding = '2px 6px';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.closeCalculator());
    headRight.appendChild(modeBtn);
    headRight.appendChild(closeBtn);
    head.appendChild(headRight);

    const body = document.createElement('div');
    body.className = 'cf-float-body';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cf-input cf-mono';
    input.placeholder = 'sin(pi/4) or sin(x) + 0.3*x';
    input.value = 'sin(x) + 0.25*x';

    const resultEl = document.createElement('div');
    resultEl.className = 'cf-calc-result cf-mono';
    resultEl.textContent = 'Ready — evaluate or plot f(x)';

    const evalNow = () => {
      const out = evaluateCalculatorExpression(input.value, {
        angleMode: this.calcAngleMode,
        ans: this.calcLastAns
      });
      if (out.ok) {
        this.calcLastAns = out.value;
        resultEl.classList.remove('err');
        resultEl.textContent = `= ${out.formatted}`;
        this.calcHistory.unshift(`${input.value.trim()} = ${out.formatted}`);
        if (this.calcHistory.length > 4) this.calcHistory.pop();
        renderHistory();
      } else {
        resultEl.classList.add('err');
        resultEl.textContent = out.error;
      }
    };

    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        evalNow();
      }
    });

    const keypad = document.createElement('div');
    keypad.className = 'cf-calc-keys';
    const keys = [
      'sin(', 'cos(', 'tan(', 'sqrt(', 'log(',
      'ln(', 'pi', 'x', '^', '(',
      '7', '8', '9', '/', ')',
      '4', '5', '6', '*', 'C',
      '1', '2', '3', '-', '⌫',
      '0', '.', 'ans', '+', '='
    ];
    for (const k of keys) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cf-calc-key${k === '=' ? ' primary' : ''}`;
      b.textContent = k;
      b.addEventListener('click', () => {
        if (k === '=') {
          evalNow();
        } else if (k === 'C') {
          input.value = '';
          resultEl.classList.remove('err');
          resultEl.textContent = 'Cleared';
        } else if (k === '⌫') {
          input.value = input.value.slice(0, -1);
        } else {
          input.value += k;
          input.focus();
        }
      });
      keypad.appendChild(b);
    }

    const plotBtn = document.createElement('button');
    plotBtn.type = 'button';
    plotBtn.className = 'cf-btn cf-btn-primary';
    plotBtn.style.width = '100%';
    plotBtn.textContent = '📈 Plot on Board';
    plotBtn.addEventListener('click', () => {
      const expr = input.value.trim();
      if (!expr) {
        this.cb.onToast('Enter an expression to plot');
        return;
      }
      this.cb.onPlotExpression(expr);
    });

    const histEl = document.createElement('div');
    histEl.className = 'cf-calc-hist cf-mono';
    const renderHistory = () => {
      histEl.innerHTML = this.calcHistory.map((h) => `<div>${escapeHtml(h)}</div>`).join('');
    };
    renderHistory();

    body.appendChild(input);
    body.appendChild(resultEl);
    body.appendChild(keypad);
    body.appendChild(plotBtn);
    body.appendChild(histEl);

    el.appendChild(head);
    el.appendChild(body);
    makeDraggableWidget(el, head, this.stage);
    this.stage.appendChild(el);
    this.calcEl = el;
  }

  closeCalculator(): void {
    if (this.calcEl) {
      this.calcEl.remove();
      this.calcEl = null;
    }
  }

  // --------------------------------------------------------------------------
  // 2. Classroom Timer & Stopwatch Widget
  // --------------------------------------------------------------------------
  openTimer(): void {
    if (this.timerEl) return;
    const el = document.createElement('div');
    el.className = 'cf-float-widget cf-timer-widget cf-panel';
    el.style.right = '16px';
    el.style.top = '16px';

    const head = document.createElement('div');
    head.className = 'cf-float-head';
    head.innerHTML = `<span>⏱ Classroom Timer</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cf-btn';
    closeBtn.style.padding = '2px 6px';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.closeTimer());
    head.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'cf-float-body';

    const renderTimerBody = () => {
      body.innerHTML = '';

      // Mode switch
      const modeRow = document.createElement('div');
      modeRow.className = 'cf-seg-row';
      const cdBtn = document.createElement('button');
      cdBtn.type = 'button';
      cdBtn.className = `cf-btn${this.timerMode === 'countdown' ? ' active' : ''}`;
      cdBtn.textContent = 'Countdown';
      cdBtn.addEventListener('click', () => {
        this.stopTimerTick();
        this.timerMode = 'countdown';
        renderTimerBody();
      });
      const swBtn = document.createElement('button');
      swBtn.type = 'button';
      swBtn.className = `cf-btn${this.timerMode === 'stopwatch' ? ' active' : ''}`;
      swBtn.textContent = 'Stopwatch';
      swBtn.addEventListener('click', () => {
        this.stopTimerTick();
        this.timerMode = 'stopwatch';
        renderTimerBody();
      });
      modeRow.appendChild(cdBtn);
      modeRow.appendChild(swBtn);
      body.appendChild(modeRow);

      // Clock readout
      const sec = this.timerMode === 'countdown' ? this.timerRemainingSec : this.stopwatchSec;
      const readout = document.createElement('div');
      readout.className = `cf-timer-readout cf-mono${this.timerMode === 'countdown' && sec <= 10 && sec > 0 ? ' warn' : ''}`;
      readout.textContent = formatClock(sec);
      body.appendChild(readout);

      // Progress bar for countdown
      if (this.timerMode === 'countdown') {
        const barTrack = document.createElement('div');
        barTrack.className = 'cf-progress-track';
        const pct = this.timerDurationSec > 0 ? Math.max(0, Math.min(100, (this.timerRemainingSec / this.timerDurationSec) * 100)) : 0;
        const barFill = document.createElement('div');
        barFill.className = 'cf-progress-fill';
        barFill.style.width = `${pct}%`;
        barTrack.appendChild(barFill);
        body.appendChild(barTrack);

        const presets = document.createElement('div');
        presets.className = 'cf-chip-row';
        for (const mins of [1, 3, 5, 10]) {
          const p = document.createElement('button');
          p.type = 'button';
          p.className = `cf-chip${this.timerDurationSec === mins * 60 ? ' active' : ''}`;
          p.textContent = `${mins}m`;
          p.addEventListener('click', () => {
            this.stopTimerTick();
            this.timerDurationSec = mins * 60;
            this.timerRemainingSec = mins * 60;
            renderTimerBody();
          });
          presets.appendChild(p);
        }
        const customInput = document.createElement('input');
        customInput.type = 'number';
        customInput.min = '1';
        customInput.max = '90';
        customInput.className = 'cf-input cf-mono';
        customInput.style.width = '54px';
        customInput.style.padding = '3px 6px';
        customInput.title = 'Custom minutes';
        customInput.placeholder = 'min';
        customInput.addEventListener('change', () => {
          const m = Math.max(1, Math.min(90, Math.round(Number(customInput.value) || 2)));
          this.stopTimerTick();
          this.timerDurationSec = m * 60;
          this.timerRemainingSec = m * 60;
          renderTimerBody();
        });
        presets.appendChild(customInput);
        body.appendChild(presets);
      }

      // Controls
      const ctrlRow = document.createElement('div');
      ctrlRow.className = 'cf-seg-row';
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'cf-btn cf-btn-primary';
      startBtn.textContent = this.timerRunning ? '⏸ Pause' : '▶ Start';
      startBtn.addEventListener('click', () => {
        if (this.timerRunning) {
          this.stopTimerTick();
        } else {
          if (this.timerMode === 'countdown' && this.timerRemainingSec <= 0) {
            this.timerRemainingSec = this.timerDurationSec;
          }
          this.timerRunning = true;
          this.timerInterval = window.setInterval(() => {
            if (this.timerMode === 'countdown') {
              this.timerRemainingSec = Math.max(0, this.timerRemainingSec - 1);
              if (this.timerRemainingSec === 0) {
                this.stopTimerTick();
                playGentleChime();
                this.cb.onToast('⏱ Time is up!');
              }
            } else {
              this.stopwatchSec++;
            }
            renderTimerBody();
          }, 1000);
        }
        renderTimerBody();
      });

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'cf-btn';
      resetBtn.style.borderColor = 'var(--cf-btn-border)';
      resetBtn.textContent = '↺ Reset';
      resetBtn.addEventListener('click', () => {
        this.stopTimerTick();
        if (this.timerMode === 'countdown') this.timerRemainingSec = this.timerDurationSec;
        else this.stopwatchSec = 0;
        renderTimerBody();
      });

      ctrlRow.appendChild(startBtn);
      ctrlRow.appendChild(resetBtn);
      body.appendChild(ctrlRow);
    };

    renderTimerBody();
    el.appendChild(head);
    el.appendChild(body);
    makeDraggableWidget(el, head, this.stage);
    this.stage.appendChild(el);
    this.timerEl = el;
  }

  private stopTimerTick(): void {
    this.timerRunning = false;
    if (this.timerInterval !== null) {
      window.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  closeTimer(): void {
    this.stopTimerTick();
    if (this.timerEl) {
      this.timerEl.remove();
      this.timerEl = null;
    }
  }

  // --------------------------------------------------------------------------
  // 3. Quick Live Class Poll / Exit Ticket Widget
  // --------------------------------------------------------------------------
  openPoll(): void {
    if (this.pollEl) return;
    const el = document.createElement('div');
    el.className = 'cf-float-widget cf-poll-widget cf-panel';
    el.style.left = '16px';
    el.style.bottom = '16px';

    const head = document.createElement('div');
    head.className = 'cf-float-head';
    head.innerHTML = `<span>🗳 Live Class Poll</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cf-btn';
    closeBtn.style.padding = '2px 6px';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.closePoll());
    head.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'cf-float-body';

    const renderPollBody = () => {
      body.innerHTML = '';

      const qInput = document.createElement('input');
      qInput.type = 'text';
      qInput.className = 'cf-input';
      qInput.value = this.pollQuestion;
      qInput.placeholder = 'Enter quick check question...';
      qInput.addEventListener('input', () => {
        this.pollQuestion = qInput.value;
      });
      qInput.addEventListener('keydown', (e) => e.stopPropagation());
      body.appendChild(qInput);

      const keys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
      const colors: Record<'A' | 'B' | 'C' | 'D', string> = {
        A: '#38bdf8',
        B: '#5eead4',
        C: '#fbbf24',
        D: '#f472b6'
      };
      const total = keys.reduce((s, k) => s + this.pollCounts[k], 0);

      const list = document.createElement('div');
      list.className = 'cf-poll-list';
      for (const k of keys) {
        const count = this.pollCounts[k];
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;

        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'cf-poll-row';
        row.title = `Click to add vote for ${k} (Shift+Click to subtract)`;
        row.innerHTML = `
          <div class="cf-poll-bar" style="width:${pct}%; background:${colors[k]}38"></div>
          <span class="cf-poll-opt" style="color:${colors[k]}">${k}</span>
          <span class="cf-poll-stat cf-mono">${count} (${pct}%)</span>
        `;
        row.addEventListener('click', (e) => {
          if (e.shiftKey) {
            this.pollCounts[k] = Math.max(0, this.pollCounts[k] - 1);
          } else {
            this.pollCounts[k]++;
          }
          renderPollBody();
        });
        list.appendChild(row);
      }
      body.appendChild(list);

      const foot = document.createElement('div');
      foot.className = 'cf-poll-foot';
      const totalSpan = document.createElement('span');
      totalSpan.className = 'cf-mono';
      totalSpan.style.fontSize = '11px';
      totalSpan.style.color = 'var(--cf-muted)';
      totalSpan.textContent = `${total} votes`;

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'cf-btn';
      resetBtn.style.padding = '3px 7px';
      resetBtn.style.fontSize = '11px';
      resetBtn.textContent = 'Reset';
      resetBtn.addEventListener('click', () => {
        this.pollCounts = { A: 0, B: 0, C: 0, D: 0 };
        renderPollBody();
      });

      const stampBtn = document.createElement('button');
      stampBtn.type = 'button';
      stampBtn.className = 'cf-btn cf-btn-primary';
      stampBtn.style.padding = '3px 9px';
      stampBtn.style.fontSize = '11px';
      stampBtn.textContent = '📊 Stamp';
      stampBtn.addEventListener('click', () => {
        this.cb.onStampPollChart(this.pollQuestion, { ...this.pollCounts });
      });

      foot.appendChild(totalSpan);
      foot.appendChild(resetBtn);
      foot.appendChild(stampBtn);
      body.appendChild(foot);
    };

    renderPollBody();
    el.appendChild(head);
    el.appendChild(body);
    makeDraggableWidget(el, head, this.stage);
    this.stage.appendChild(el);
    this.pollEl = el;
  }

  closePoll(): void {
    if (this.pollEl) {
      this.pollEl.remove();
      this.pollEl = null;
    }
  }

  destroy(): void {
    this.closeCalculator();
    this.closeTimer();
    this.closePoll();
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
