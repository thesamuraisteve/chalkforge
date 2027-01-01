export class HistoryStack<T> {
  private past: T[] = [];
  private future: T[] = [];
  private current: T;
  private readonly maxDepth: number;

  constructor(initialState: T, maxDepth = 100) {
    this.current = structuredClone(initialState);
    this.maxDepth = Math.max(5, maxDepth);
  }

  get state(): T {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get undoCount(): number {
    return this.past.length;
  }

  get redoCount(): number {
    return this.future.length;
  }

  push(nextState: T): void {
    this.past.push(this.current);
    if (this.past.length > this.maxDepth) {
      this.past.shift();
    }
    this.current = structuredClone(nextState);
    this.future = [];
  }

  replaceCurrent(nextState: T): void {
    this.current = structuredClone(nextState);
  }

  undo(): T | null {
    if (this.past.length === 0) return null;
    const prev = this.past.pop()!;
    this.future.push(this.current);
    this.current = prev;
    return structuredClone(this.current);
  }

  redo(): T | null {
    if (this.future.length === 0) return null;
    const next = this.future.pop()!;
    this.past.push(this.current);
    this.current = next;
    return structuredClone(this.current);
  }

  reset(newState: T): void {
    this.past = [];
    this.future = [];
    this.current = structuredClone(newState);
  }
}
