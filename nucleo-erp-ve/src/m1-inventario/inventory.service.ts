import { ErpEventBus } from '../core/event-bus.ts';

export interface Product {
  sku: string;
  name: string;
  type: 'GOOD' | 'SERVICE' | 'RECIPE_BOM';
  taxRate: 0 | 8 | 16;
  avgCostUsd: number;
  salePriceUsd: number;
  minStock: number;
  stock: number;
  bom?: Array<{ componentSku: string; quantity: number }>;
}

export interface KardexEntry {
  timestamp: string;
  type: 'SALE_OUT' | 'DELIVERY_OUT' | 'PURCHASE_IN' | 'CREDIT_NOTE_IN';
  sku: string;
  reference: string;
  quantity: number;
  unitCostUsd: number;
  totalCostUsd: number;
}

export class InventoryModule {
  private products = new Map<string, Product>();
  public readonly kardex: KardexEntry[] = [];

  constructor(private readonly bus: ErpEventBus) {}

  registerProduct(product: Product): void {
    this.products.set(product.sku, { ...product });
  }

  getProduct(sku: string): Product {
    const p = this.products.get(sku);
    if (!p) throw new Error(`[M1-Inventario] SKU no encontrado: ${sku}`);
    return p;
  }

  listProducts(): Product[] {
    return Array.from(this.products.values());
  }

  /** Descuenta inventario o explota receta BOM, retornando el costo total en USD */
  async deductForSale(
    lines: Array<{ sku: string; quantity: number }>,
    reference: string,
    isFiscal: boolean
  ): Promise<number> {
    let totalCostUsd = 0;
    for (const line of lines) {
      const prod = this.getProduct(line.sku);
      if (prod.type === 'RECIPE_BOM' && prod.bom?.length) {
        for (const comp of prod.bom) {
          const item = this.getProduct(comp.componentSku);
          const qtyToDeduct = comp.quantity * line.quantity;
          if (item.stock < qtyToDeduct) {
            throw new Error(`[M1-Inventario] Stock insuficiente de insumo ${item.sku}`);
          }
          item.stock -= qtyToDeduct;
          const cost = item.avgCostUsd * qtyToDeduct;
          totalCostUsd += cost;
          this.kardex.push({
            timestamp: new Date().toISOString(),
            type: isFiscal ? 'SALE_OUT' : 'DELIVERY_OUT',
            sku: item.sku,
            reference: `${reference} (BOM:${prod.sku})`,
            quantity: -qtyToDeduct,
            unitCostUsd: item.avgCostUsd,
            totalCostUsd: cost,
          });
        }
      } else {
        if (prod.type !== 'SERVICE' && prod.stock < line.quantity) {
          throw new Error(`[M1-Inventario] Stock insuficiente para ${prod.sku}`);
        }
        if (prod.type !== 'SERVICE') prod.stock -= line.quantity;
        const cost = prod.avgCostUsd * line.quantity;
        totalCostUsd += cost;
        this.kardex.push({
          timestamp: new Date().toISOString(),
          type: isFiscal ? 'SALE_OUT' : 'DELIVERY_OUT',
          sku: prod.sku,
          reference,
          quantity: -line.quantity,
          unitCostUsd: prod.avgCostUsd,
          totalCostUsd: cost,
        });
      }
    }
    await this.bus.publish(
      'inventory.deducted',
      { reference, totalCostUsd },
      `[M1] Stock descontado por ${reference} (Costo Kardex: $${totalCostUsd.toFixed(2)})`
    );
    return totalCostUsd;
  }

  /** Ingresa mercancía por compra o devolución (Nota de Crédito) recalculando costo promedio */
  async receiveStock(
    sku: string,
    quantity: number,
    unitCostUsd: number,
    reference: string,
    type: 'PURCHASE_IN' | 'CREDIT_NOTE_IN'
  ): Promise<void> {
    const prod = this.getProduct(sku);
    if (type === 'PURCHASE_IN' && prod.type !== 'SERVICE') {
      const currentVal = prod.stock * prod.avgCostUsd;
      const incomingVal = quantity * unitCostUsd;
      const newStock = prod.stock + quantity;
      prod.avgCostUsd = newStock > 0 ? (currentVal + incomingVal) / newStock : unitCostUsd;
      prod.stock = newStock;
    } else if (prod.type !== 'SERVICE') {
      prod.stock += quantity;
    }

    this.kardex.push({
      timestamp: new Date().toISOString(),
      type,
      sku,
      reference,
      quantity,
      unitCostUsd,
      totalCostUsd: quantity * unitCostUsd,
    });

    await this.bus.publish(
      'inventory.received',
      { sku, quantity, reference, type },
      `[M1] Entrada Kardex ${type}: +${quantity} ${sku} (${reference})`
    );
  }

  getLowStockAlerts(): Product[] {
    return this.listProducts().filter((p) => p.type !== 'SERVICE' && p.stock <= p.minStock);
  }
}
