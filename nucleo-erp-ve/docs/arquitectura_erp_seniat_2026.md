# Arquitectura ERP PWA Modular + Facturación Digital SENIAT (2026–2027)

> [!IMPORTANT]
> **Actualización Normativa Crítica (Finales de 2026):** El marco fiscal venezolano cambió radicalmente en el segundo semestre de 2026 con dos providencias clave que favorecen directamente la construcción de tu propio ERP/PWA a la medida:
> 1. **SNAT/2026/00084** (Gaceta Oficial N.º 43.435, 12/08/2026): **Derogó la SNAT/2024/000121**, eliminando el régimen de homologación previa obligatoria para proveedores de software de facturación.
> 2. **SNAT/2026/00093** (Gaceta Oficial N.º 43.484, 21/10/2026 — entrada en vigor: **19 de abril de 2027**): Hace **opcional la máquina fiscal**, prohíbe formas libres, deja los talonarios de papel solo para contingencias y consagra la **facturación digital** mediante canales gratuitos del SENIAT o Imprentas Digitales autorizadas.

---

## 1. Investigación Fiscal: Facturación Digital del SENIAT

### 1.1. Los 3 Medios de Emisión Autorizados (Art. 4, SNAT/2026/00093)

A partir de la nueva providencia, el contribuyente tiene **libre elección** (Art. 5) entre:

1. **Portal Web y Aplicativo Móvil Gratuitos del SENIAT:** Canales institucionales sin costo anunciados para finales de 2026, con modo offline y sincronización. *Estado técnico a diciembre 2026:* El SENIAT aún debe publicar el **Manual Técnico definitivo y los endpoints de su API** (mencionada expresamente en el Art. 7 para reporte de contingencias).
2. **Imprenta Digital o Proveedor Tecnológico Autorizado:** Empresas autorizadas por el SENIAT (bajo SNAT/2018/0141, SNAT/2024/000102 o SNAT/2026/00093) que validan la estructura del documento, asignan el **Número de Control único y consecutivo**, garantizan acceso 365 días al SENIAT y ofrecen **API REST en producción hoy**.
3. **Máquina Fiscal Autorizada:** Sigue siendo válida si el comercio ya la posee, pero **deja de ser obligatoria** incluso para rubros que antes estaban forzados (restaurantes, panaderías, bares, ferreterías, etc.).

> [!WARNING]
> **Talonarios físicos (Contingencia obligatoria — Art. 6 y 7):** Todos los contribuyentes que facturen digitalmente **están obligados** a mantener en el local formatos preimpresos de contingencia (por apagones o caída severa de internet). Al superarse la falla, todo lo emitido en físico debe registrarse y enviarse en **PDF al día siguiente** a la imprenta digital o a la API del SENIAT.

---

### 1.2. Requisitos Obligatorios de la Factura Digital (Arts. 8 y 9, SNAT/2026/00093)

Tu ERP debe garantizar que cada documento emitido contenga de forma inmutable:

| Campo | Especificación Técnica SENIAT |
| :--- | :--- |
| **Denominación** | `"Factura"`, `"Nota de Crédito"`, `"Nota de Débito"`, `"Orden de Entrega"` o `"Guía de Despacho"`. |
| **Numeración** | Consecutiva y única (por serie si hay múltiples sucursales sin facturación centralizada, Art. 20). |
| **Número de Control** | Formato `N° de Control 00-XXXXXXXX` (identificador de 2 dígitos + secuencial de hasta 8 dígitos) + rango asignado `"desde el N° ... hasta el N° ..."`. |
| **Emisor** | Razón social, domicilio fiscal y RIF. *(Nota: SNAT/2026/00080 eliminó el vencimiento de 3 años del RIF).* |
| **Receptor** | Razón social y RIF (o C.I./Pasaporte si es persona natural que no requiere crédito fiscal). |
| **Fecha y Hora** | Fecha en 8 dígitos (`DDMMAAAA`) y hora en formato `HH.MM.SS` con indicador `a.m.` / `p.m.`. |
| **Detalle y Código** | Descripción, cantidad, precio, **código de operación vinculado al inventario** (Art. 9.2) y marca **`(E)`** junto a ítems exentos/exonerados. |
| **Impuestos y Divisas** | Base imponible discriminada por alícuota IVA (16%, 8%, 0%/Exento), IGTF (3% si aplica), y si se pacta en divisas: **monto en moneda extranjera, equivalente en bolívares y tipo de cambio BCV aplicable**. |
| **Datos de Imprenta** | Razón social, RIF, nomenclatura/fecha de providencia de autorización y fecha de asignación del número de control (8 dígitos). |
| **Conservación Legal** | Resguardo electrónico obligatorio entre **6 y 10 años** (prescripción tributaria). |
| **Retenciones (Art. 18)** | Comprobantes de retención IVA/ISLR con numeración de **14 dígitos**: `AAAAMMSSSSSSSS`. |

---

### 1.3. ¿Factura por cada venta o una sola factura al cierre de caja?

**Respuesta taxativa: DEBES emitir una factura por cada operación/venta.**

- **Base legal:** Ley del IVA (Art. 54) y Providencia SNAT/2026/00093. Emitir una sola factura global al final del día ocultando las ventas individuales constituye un **ilícito formal sancionable** con multas y cierre temporal del establecimiento.
- **Única excepción legal (Arts. 34–36, PA 00093):** Solo las **estaciones de servicio de combustible** están autorizadas temporalmente a emitir un documento equivalente por el total diario de operaciones (y aun así deben emitir factura individual si el cliente la solicita para crédito fiscal).
- **Lo que SÍ se consolida al cierre del día:**
  - En el **Libro de Ventas IVA**, las facturas emitidas a consumidores finales (no contribuyentes) o mediante máquina fiscal (Reporte Z) pueden asentarse en un **resumen diario consolidado** indicando `desde factura N° X hasta factura N° Y`, pero **las facturas individuales ya fueron emitidas una por una** en el momento de cada venta.
- **Nota de Entrega ≠ Factura:** Una nota de entrega solo ampara traslado de mercancía (Art. 14). Nunca sustituye a la factura ni sirve para declarar IVA.

---

### 1.4. Comparativa de Costos y Alternativas (Mercado Venezuela 2026)

| Alternativa | Tipo | Costo Referencial (2026) | API para ERP Propio | Ventajas / Limitaciones |
| :--- | :--- | :--- | :--- | :--- |
| **Portal / App SENIAT** | Canal Estatal Gratuito | **\$0** | Pendiente de Manual Técnico oficial (Art. 7) | Gratis, ideal para muy bajo volumen o microemprendedores. No automatiza inventario, contabilidad ni POS hoy. |
| **Fina Partner** (`finapartner.com`) | SaaS Administrativo + Facturación | **\$35/mes + IVA** (Promo trimestral \$23,30/mes inicial, luego \$31,50/mes) | Cerrado (es un SaaS final, no API para tu ERP) | Muy fácil para PyMEs, usuarios ilimitados, Bs/\$, IGTF, Cashea, IA "Nina", créditos Fina Presta. **Limitación:** No es contabilidad VEN-NIF completa ni ERP multi-industria personalizable. |
| **CG La Imprenta Digital** | Imprenta Digital Autorizada | **Planes sin vencimiento:** \$49 + IVA (100 N° control), \$199 (500), \$340 (1.000). **Volumen:** \$0,09–\$0,16 c/u + \$55–\$150/año almacenamiento | **API REST 100% gratuita** + 10 años de resguardo | **Mejor relación costo/flexibilidad** para integrar en tu ERP a la medida. Los números de control no caducan al mes. |
| **The Factory HKA** | Imprenta Digital Autorizada | **Básico:** \$15/mes IVA inc. (50 N° control; \$140/año). **Premium:** \$25/mes IVA inc. (100 N° control; \$250/año). Corporativos a medida | **API REST** (Portal de Desarrolladores) | Líder histórico en Venezuela (22+ años), excelente soporte y ecosistema. Costo mensual recurrente. |
| **Unidigital / Smart Factura** | Imprentas Digitales Autorizadas | Bajo cotización según volumen mensual | **API REST** documentada (Postman / OpenAPI) | Sólidas para medianas/grandes empresas con alto volumen de facturación B2B/retail. |

---

### 1.5. ¿Puedo integrar mi ERP/PWA a la medida por API o MCP? (Estrategia Ideal)

**Sí, y hoy es el mejor momento legal para hacerlo** porque la **SNAT/2026/00084** eliminó la homologación previa del software ERP.

1. **¿Qué hacer con la API del SENIAT hoy?**
   - El SENIAT **no ofrece un servidor MCP** y su API directa aún no tiene Manual Técnico público (diciembre 2026).
   - **La arquitectura ganadora** es implementar un **Patrón Adaptador Fiscal (`FiscalProviderInterface`)** dentro de tu ERP:
     - **Hoy (Producción inmediata):** Conectas tu ERP vía **API REST** a una **Imprenta Digital autorizada** (recomendamos **CG La Imprenta Digital** para PyMEs/clientes nuevos por su API gratuita y lotes sin vencimiento, más un conector para **The Factory HKA** para clientes que ya trabajan con ellos).
     - **Mañana (Cuando el SENIAT libere su API oficial):** Solo agregas un adaptador `SeniatDirectApiAdapter` sin tocar una sola línea de tu POS, Inventario ni Contabilidad.
2. **Tu propia Capa MCP (Model Context Protocol):**
   - Aunque el SENIAT no use MCP, **tú SÍ construyes un MCP Server interno en tu ERP**. Esto expone herramientas seguras (`get_stock_alerts`, `create_draft_invoice`, `calculate_igtf_and_bcv`, `audit_vat_book`, `simulate_cashflow`) para que un Copiloto IA (muy superior a "Nina" de FinaPartner) opere tu ERP por lenguaje natural con control de permisos RBAC y aprobación humana antes de timbrar facturas fiscales.

---

## 2. Arquitectura ERP Modular: "Núcleo Inmutable + Capa Operativa Enchufable"

Tu visión arquitectónica es **exactamente la que separa un software amateur de un ERP clase mundial**:

- **Capa 0 (Personalizable por Cliente/Rubro):** Flujos de trabajo operativos según áreas y roles (ej. Mesas/Comandas en restaurante, Citas/Órdenes en clínica o taller, Tallas/Colores en tienda de ropa, Rutas/Preventa en distribuidora).
- **Núcleo Inmutable (Módulos 1 al 9):** Un motor estándar administrativo, de inventario, fiscal, tesorería y contabilidad VEN-NIF. Toda operación de la Capa 0 se traduce en un **evento estandarizado** (`CommercialOrderConfirmed`) que dispara automáticamente la cadena completa.

```mermaid
flowchart TD
    subgraph C0["CAPA 0: Workflows Personalizables por Rubro y Roles (RBAC)"]
        W1["Retail / POS Mostrador"]
        W2["Restaurante / Recetas y Mesas"]
        W3["Servicios / Taller / Clínica"]
        W4["Distribuidora B2B / Preventa"]
    end

    BUS(("Event Bus Interno\n(Sincronización Atómica)"))

    subgraph CORE["NÚCLEO INMUTABLE DEL ERP (Reutilizable en el 100% de tus proyectos)"]
        M1["1. Inventario & Kardex\n(PEPS/Promedio, Lotes, BOM)"]
        M2["2. Motor Comercial & POS\n(Multimoneda Bs/$, BCV, IGTF)"]
        M3["3. Motor Fiscal SENIAT\n(Adapter API + Contingencia)"]
        M4["4. Compras & CxP\n(Retenciones IVA/ISLR)"]
        M5["5. Tesorería & Bancos\n(Caja, CxC, Dif. Cambiario)"]
        M6["6. Contabilidad VEN-NIF\n(Asientos Auto + Libros IVA)"]
        M7["7. Nómina LOTTT\n(SSO, FAOV, Prestaciones)"]
        M8["8. Copiloto IA + MCP\n(Auditoría & BI Predictivo)"]
        M9["9. Seguridad & PWA Offline\n(IndexedDB + Auditoría 10 años)"]
    end

    subgraph EXT["Conectores Externos (Adaptadores Intercambiables)"]
        E1["Imprenta Digital API\n(CG / HKA / Unidigital)"]
        E2["API Directa SENIAT\n(Plug-in PA 00093)"]
        E3["Tasa BCV + Pasarelas\n(Pago Móvil / Cashea / Zelle)"]
    end

    C0 -->|"Evento: OrderConfirmed"| BUS
    BUS --> M2
    M2 -->|"Descuenta Stock / Receta"| M1
    M2 -->|"Solicita N° Control"| M3
    M2 -->|"Registra Cobro / CxC"| M5
    M3 <--> E1
    M3 -.->|"Listo para activar"| E2
    M2 <--> E3
    M4 -->|"Ingresa Stock + Costo"| M1
    M4 -->|"Genera Retención 14 díg."| M3
    M4 -->|"Registra CxP / Pago"| M5
    M1 & M2 & M3 & M4 & M5 & M7 -->|"Asientos Automáticos"| M6
    M6 & M1 & M5 --> M8
    M9 -.-> CORE
```

---

## 3. Desglose Detallado de los 9 Módulos Separados y Sincronizados

### Capa 0: Motor de Rubros, Áreas y Roles (Lo único que personalizas por empresa)
- **Constructor de Flujos (Workflows):** Define los estados previos a la venta (ej. `Cotización → Orden de Trabajo → Control de Calidad → Listo para Facturar`).
- **RBAC Granular (Roles por Área):** Almacenista (solo ve cantidades, no costos ni márgenes), Cajero (vende y cierra su turno ciego sin ver totales esperados), Gerente (aprueba notas de crédito y descuentos), Contador (acceso de solo lectura a libros y asientos).
- **Adaptadores de Dominio:** Plantillas preconfiguradas para *Retail/Bodega*, *Restaurante/Panadería (Recetas/BOM)*, *Ferretería (Unidades de medida/fraccionamiento)*, *Electrónica (Seriales/IMEI)* y *Servicios Profesionales*.

### Módulo 1: Inventario Avanzado & Kardex Multi-Almacén
- **Valuación dual:** Costo promedio ponderado o PEPS en **USD (moneda funcional)** y **Bs (moneda legal)** simultáneamente.
- **Trazabilidad total:** Múltiples almacenes/sucursales, lotes y fechas de vencimiento (FEFO), seriales/IMEI, variantes (talla/color), kits y **Recetas/BOM** (al vender 1 hamburguesa, descuenta 150g de carne, 1 pan y 20g de queso).
- **Control inteligente:** Alertas de stock mínimo, punto de reorden automático según velocidad de venta, registro de mermas/daños con asiento contable de pérdida.

### Módulo 2: Motor Comercial, POS & Ventas Omnicanal (PWA Offline-First)
- **Flujo documental limpio:** Presupuesto → Pedido → Nota de Entrega (interna, mueve stock en consignación) → **Factura Fiscal**.
- **Multimoneda nativa Venezuela:** Precios anclados a USD/EUR con conversión instantánea a **tasa oficial BCV del día** (sincronizada automáticamente).
- **Pagos mixtos en una sola venta:** El cliente paga \$10 en efectivo + Bs. 2.500 por Pago Móvil + \$15 por Cashea/Punto. El sistema calcula automáticamente el **IGTF del 3% únicamente sobre la fracción pagada en divisas** (si la empresa es Sujeto Pasivo Especial).

### Módulo 3: Motor Fiscal & Facturación Digital SENIAT
- **Patrón Adaptador (`FiscalProviderInterface`):** Desacopla tu ERP del proveedor fiscal. Soporta múltiples proveedores por empresa o sucursal (`CG`, `HKA`, `Unidigital`, `SENIAT_API`, `Contingencia`).
- **Documentos completos PA 00093:** Facturas, Notas de Crédito (para anulaciones/devoluciones, nunca borrar facturas), Notas de Débito, Guías de Despacho y Comprobantes de Retención (14 dígitos `AAAAMMSSSSSSSS`).
- **Bóveda Fiscal Inmutable (10 años):** Almacena el JSON estructurado, PDF firmado, hash SHA-256 y QR verificable.
- **Modo Contingencia Inteligente:** Si cae internet, permite registrar el número de factura y control del talonario físico de contingencia y encola la subida del PDF para el día siguiente (cumpliendo Art. 7).

### Módulo 4: Compras, Proveedores & Cuentas por Pagar (CxP)
- **Ciclo de abastecimiento:** Requisición automática por stock bajo → Orden de Compra → Recepción en almacén (actualiza Kardex y recalcula costo promedio y precios de venta sugeridos).
- **Cumplimiento tributario:** Registro de facturas de compra, cálculo automático de **Retenciones de IVA (75% o 100%) e ISLR**, emisión del comprobante fiscal y exportación del **archivo TXT oficial** para cargar en el portal del SENIAT.

### Módulo 5: Tesorería, Cajas, Bancos & Diferencial Cambiario
- **Cierre de Caja Ciego Multimoneda:** El cajero declara lo que contó en gaveta (Bs, USD, EUR, vouchers de punto, referencias Pago Móvil/Zelle); el sistema audita sobrantes/faltantes al instante.
- **CxC y CxP con Envejecimiento:** Control de créditos (incluyendo cuotas tipo Cashea o crédito B2B), alertas automáticas por WhatsApp/correo antes del vencimiento.
- **Motor de Diferencial Cambiario Real:** Si vendiste a crédito a tasa Bs. 50/\$ y cobraste 15 días después a tasa Bs. 54/\$, el sistema calcula y contabiliza automáticamente la **Ganancia o Pérdida por Diferencial Cambiario** (el punto ciego donde quiebran la mayoría de las PyMEs en Venezuela).

### Módulo 6: Contabilidad Automática VEN-NIF & Libros Fiscales
- **Cero doble digitación:** Cada evento del ERP dispara una plantilla contable configurable (partida doble automática en Bs y moneda funcional).
- **Libros Legales Venezuela:** Libro de Compras IVA, Libro de Ventas IVA (con columnas discriminadas por alícuota, exento, retenciones e IGTF), Libro Diario, Libro Mayor, Balance de Comprobación, Estado de Resultados y Estado de Situación Financiera (VEN-NIF PyME).

### Módulo 7: Talento Humano & Nómina Venezuela (LOTTT)
- Gestión de empleados, salarios base + bonificaciones no salariales, Cestaticket, deducciones legales (**SSO, RPE, FAOV, INCES**), cálculo de vacaciones, utilidades y prestaciones sociales, con generación automática del asiento de nómina y dispersión bancaria.

### Módulo 8: Inteligencia Artificial (Copiloto + MCP Server) & BI
- **Por qué supera a "Nina" de FinaPartner:** No solo responde preguntas básicas; al operar sobre un **MCP Server estructurado** conectado a todos los módulos:
  - Detecta **margen real erosionado por diferencial cambiario** antes de que pierdas capital de reposición.
  - Ejecuta **pre-auditoría fiscal SENIAT** (detecta saltos de numeración, facturas sin número de control, descuadres entre Libro de Ventas y Declaración IVA).
  - Genera **órdenes de compra predictivas** basadas en rotación histórica y estacionalidad.

### Módulo 9: Arquitectura Técnica PWA Offline-First & Gobernanza
- **Resiliencia venezolana (Offline-First):** Frontend PWA (React/Next.js + Tailwind) con **IndexedDB** local y **Service Workers** para seguir cobrando y consultando stock si se va internet, sincronizando al reconectar.
- **Multi-Tenant y Multi-Sucursal:** Una sola base de código que te permite vender este ERP como **SaaS a múltiples empresas** (cada una con su esquema aislado, su propia Capa 0 personalizada y su propia imprenta digital).
- **Bitácora Inmutable (Audit Log):** Registro criptográfico de quién creó, modificó o anuló cada documento, con IP, dispositivo y timestamp.

---

## 4. Matriz de Sincronización de Flujos (Ejemplo: 1 Venta POS)

Cuando un cajero cobra una venta en la **Capa 0 / Módulo 2**, esto ocurre en milisegundos de forma atómica y sincronizada:

| Paso | Módulo Impactado | Acción Automática Sincronizada |
| :---: | :--- | :--- |
| **1** | **M2 · Comercial/POS** | Calcula subtotal en USD y Bs (tasa BCV), IVA 16%, exentos `(E)` e IGTF 3% (solo sobre pago en divisas). |
| **2** | **M3 · Fiscal SENIAT** | Llama al `FiscalProviderInterface` (API Imprenta Digital) → obtiene `N° Control 00-XXXXXXXX`, PDF fiscal y QR. |
| **3** | **M1 · Inventario** | Descuenta unidades (o ingredientes de receta BOM) del almacén asignado y registra salida en Kardex al costo promedio. |
| **4** | **M5 · Tesorería** | Ingresa los fondos en cada cuenta/gaveta (Efectivo USD, Pago Móvil Bs, Punto de Venta) o genera cuenta por cobrar (CxC). |
| **5** | **M6 · Contabilidad** | Genera **2 asientos VEN-NIF automáticos**: (a) Ingreso por Venta + Débito Fiscal IVA + IGTF vs Caja/Banco/CxC; (b) Costo de Venta vs Inventario. Actualiza el **Libro de Ventas IVA**. |
| **6** | **M8 · IA / BI** | Recalcula utilidad neta en tiempo real, stock crítico y KPIs del tablero ejecutivo. |

---

## 5. Contrato Técnico del Adaptador Fiscal (`FiscalProviderInterface`)

Para que tu código nunca quede atado a un solo proveedor (y esté listo para la API del SENIAT):

```typescript
export interface FiscalDocumentPayload {
  type: 'INVOICE' | 'CREDIT_NOTE' | 'DEBIT_NOTE' | 'DELIVERY_GUIDE' | 'RETENTION';
  series: string;
  sequenceNumber: string;
  issueDate: string; // DDMMAAAA
  issueTime: string; // HH.MM.SS a.m./p.m.
  currency: 'VES' | 'USD' | 'EUR';
  exchangeRateBCV: number;
  customer: { rifOrId: string; name: string; address?: string; email?: string };
  items: Array<{
    skuCode: string; // Obligatorio Art. 9.2 PA 00093
    description: string;
    quantity: number;
    unitPriceVES: number;
    taxRate: 0 | 8 | 16; // 0 = Exento (E)
  }>;
  igtfBaseUSD?: number;
  igtfAmountVES?: number;
  referenceInvoice?: { number: string; controlNumber: string; date: string; amount: number };
}

export interface FiscalProviderInterface {
  readonly providerName: 'CG_IMPRENTA' | 'THE_FACTORY_HKA' | 'UNIDIGITAL' | 'SENIAT_DIRECT_API' | 'CONTINGENCY_OFFLINE';
  emitDocument(payload: FiscalDocumentPayload): Promise<{
    controlNumber: string;     // ej: "00-00001428"
    controlRange: string;      // ej: "desde el N° 00-00000001 hasta el N° 00-00005000"
    assignedDate: string;      // DDMMAAAA
    pdfUrl: string;
    qrHash: string;
    rawResponse: unknown;
  }>;
  reportContingencyBatch(pdfs: Array<{ controlNumber: string; pdfBase64: string }>): Promise<void>;
}
```

---

## 6. Por Qué Este Diseño Supera a FinaPartner y ERPs Tradicionales

| Capacidad | FinaPartner | ERPs Legacy (Saint / Profit / Valery) | **Tu ERP PWA Modular** |
| :--- | :---: | :---: | :---: |
| **Interfaz PWA Móvil + Offline** | Web nube (sin offline robusto) | Escritorio Windows (VPN/local) | **PWA Offline-First (IndexedDB)** |
| **Capa 0 Personalizable por Rubro** | Rígida por plantillas básicas | Difícil/costosa de modificar | **Desacoplada por Eventos** |
| **Contabilidad VEN-NIF Automática** | No (exporta Excel al contador) | Módulos separados / manuales | **100% Automática en tiempo real** |
| **Diferencial Cambiario Automático** | Básico / informativo | Manual o parcial | **Contabilizado por operación** |
| **Independencia de Imprenta Digital** | Atado a Fina | Atado a conectores cerrados | **Adapter intercambiable + API SENIAT** |
| **IA + MCP Server Propio** | Chat "Nina" cerrado | Inexistente | **MCP abierto con auditoría fiscal** |
