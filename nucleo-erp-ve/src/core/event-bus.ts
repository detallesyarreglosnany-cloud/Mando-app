/**
 * Event Bus interno para desacoplar la Capa 0 de los 9 Módulos del Núcleo.
 * Cada módulo escucha o publica eventos con trazabilidad inmutable.
 */
type EventHandler<T = any> = (payload: T) => void | Promise<void>;

export interface EventRecord {
  id: number;
  topic: string;
  timestamp: string;
  summary: string;
}

export class ErpEventBus {
  private handlers = new Map<string, EventHandler[]>();
  public readonly log: EventRecord[] = [];

  on<T>(topic: string, handler: EventHandler<T>): void {
    const list = this.handlers.get(topic) ?? [];
    list.push(handler);
    this.handlers.set(topic, list);
  }

  async publish<T>(topic: string, payload: T, summary: string): Promise<void> {
    this.log.push({
      id: this.log.length + 1,
      topic,
      timestamp: new Date().toISOString(),
      summary,
    });
    const list = this.handlers.get(topic) ?? [];
    for (const fn of list) {
      await fn(payload);
    }
  }
}
