type Handler<T> = (payload: T) => void;

export class EventEmitter<TEvents extends object> {
  private listeners = new Map<keyof TEvents, Set<Handler<any>>>();

  on<TKey extends keyof TEvents>(eventName: TKey, handler: Handler<TEvents[TKey]>): () => void {
    const handlers = this.listeners.get(eventName) ?? new Set();
    handlers.add(handler);
    this.listeners.set(eventName, handlers);
    return () => this.off(eventName, handler);
  }

  off<TKey extends keyof TEvents>(eventName: TKey, handler: Handler<TEvents[TKey]>): void {
    const handlers = this.listeners.get(eventName);
    handlers?.delete(handler);
    if (handlers?.size === 0) {
      this.listeners.delete(eventName);
    }
  }

  emit<TKey extends keyof TEvents>(eventName: TKey, payload: TEvents[TKey]): void {
    const handlers = this.listeners.get(eventName);
    if (!handlers) {
      return;
    }
    for (const handler of handlers) {
      handler(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
