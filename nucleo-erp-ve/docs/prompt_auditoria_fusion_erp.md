# Prompt Maestro: Auditoría, Gap Analysis y Complementación de tu ERP/PWA (SENIAT 2026–2027)

> [!TIP]
> **Cómo usar este documento:** Copia todo el bloque de texto dentro de la caja siguiente y pégalo directamente en el chat de tu proyecto ERP/PWA actual. El agente analizará tu código real, te dirá qué ya tienes, qué te falta y cómo acoplar los módulos nuevos sin romper lo que ya funciona.

````markdown
Actúa como un Arquitecto de Software Senior especializado en ERPs Multi-Tenant, PWA Offline-First, Contabilidad VEN-NIF y Normativa Tributaria Venezolana (SENIAT 2026–2027: Providencias SNAT/2026/00084 y SNAT/2026/00093).

Tu misión es **auditar este repositorio existente** y compararlo contra la arquitectura de referencia **"NúcleoERP VE (Capa 0 Enchufable + 9 Módulos Inmutables Sincronizados por Eventos)"** descrita abajo.

## REGLAS DE EJECUCIÓN (ESTRICTO)
1. **NO modifiques ni borres código todavía.** Primero inspecciona la estructura real de carpetas, base de datos/ORM, rutas API, estado frontend/PWA y servicios de este proyecto.
2. **Entrega primero un Diagnóstico y Matriz de Brechas (Gap Analysis)** clasificando cada módulo y requisito en:
   - `[COMPLETO]` Ya existe y cumple con el estándar.
   - `[PARCIAL / MEJORABLE]` Existe, pero le faltan campos fiscales, trazabilidad o desacoplamiento.
   - `[FALTANTE / MÓDULO NUEVO]` No existe en el proyecto actual y conviene agregarlo.
3. **Propón un Plan de Integración No Destructivo por Fases** indicando cómo conectar los módulos nuevos a mi código actual mediante un **Event Bus interno** y el **Patrón Adaptador**, preservando mis flujos existentes. Espera mi aprobación antes de escribir código.

---

## ARQUITECTURA DE REFERENCIA CONTRA LA CUAL AUDITAR

### Principio Arquitectónico Obligatorio
- **Capa 0 (Personalizable por Rubro y Roles RBAC):** Flujo operativo propio de cada empresa (Retail/POS, Restaurante/Comandas, Taller/Servicios, Clínica, Distribuidora B2B). Lo único que se personaliza por cliente. Al confirmar una operación, emite un evento estándar `CommercialOrderConfirmedEvent` hacia el Núcleo.
- **Núcleo Inmutable (Módulos 1 al 9):** Completamente separado por carpetas/módulos y sincronizado atómicamente mediante un **Event Bus interno**.

### Módulos y Requisitos Exactos a Verificar

1. **Módulo 1 · Inventario Avanzado & Kardex Multi-Moneda**
   - SKU obligatorio vinculado a código de operación fiscal (Art. 9.2 PA SNAT/2026/00093).
   - Valuación dual (costo promedio ponderado en USD funcional y Bs legal).
   - Soporte para productos simples, servicios y **Recetas / BOM** (explosión automática de insumos al vender).
   - Lotes/vencimientos, multi-almacén, alertas de stock mínimo y tabla inmutable de **Kardex**.

2. **Módulo 2 · Motor Comercial, POS & Ventas Omnicanal (PWA Offline-First)**
   - Separación estricta entre Presupuesto, Pedido, **Nota de Entrega** (sin validez fiscal ni IVA) y **Factura Fiscal** (obligatoria por cada venta individual; nunca una sola factura al cierre de caja).
   - Multimoneda nativa (USD/EUR/Bs) con **Tasa Oficial BCV** diaria.
   - **Pagos Mixtos** en una misma venta (Pago Móvil Bs + Efectivo USD/Zelle + Crédito/Cashea) con cálculo automático de **IGTF (3%) ÚNICAMENTE sobre la fracción pagada en divisas** si el tenant es Sujeto Pasivo Especial (SPE).

3. **Módulo 3 · Motor Fiscal & Facturación Digital SENIAT (PA SNAT/2026/00093)**
   - **Patrón Adaptador (`FiscalProviderInterface`):** Desacoplado para intercambiar en caliente entre Imprentas Digitales autorizadas (`CG_IMPRENTA`, `THE_FACTORY_HKA`, `UNIDIGITAL`), la futura `SENIAT_DIRECT_API` y `CONTINGENCY_OFFLINE`.
   - Campos obligatorios Arts. 8 y 9: Numeración consecutiva única, `N° de Control 00-XXXXXXXX`, rango asignado, fecha `DDMMAAAA`, hora `HH.MM.SS a.m./p.m.`, marca `(E)` en exentos, discriminación de alícuotas IVA (16%, 8%, 0%), montos en Bs y divisa + tasa BCV, datos de imprenta digital y hash SHA-256.
   - **Inmutabilidad Fiscal:** Las facturas nunca se eliminan; toda anulación o devolución genera una **Nota de Crédito** vinculada a la factura original (Art. 12) que reversa Inventario, Tesorería y Contabilidad.
   - **Bóveda Legal 10 años** + **Modo Contingencia Offline** (registro de talonario físico y cola de carga en PDF en 24h según Arts. 6 y 7).

4. **Módulo 4 · Compras, Proveedores & Retenciones (IVA / ISLR)**
   - Recepción de mercancía que actualiza Kardex y recalcula costo promedio.
   - Generación automática de **Comprobantes de Retención IVA (75%/100%) e ISLR** con numeración obligatoria de **14 dígitos (`AAAAMMSSSSSSSS`, Art. 18 PA 00093)** y exportación TXT para el portal SENIAT.

5. **Módulo 5 · Tesorería, Cajas, Bancos & Diferencial Cambiario**
   - Cierre de caja ciego multimoneda, conciliación bancaria, Cuentas por Cobrar (CxC) y Cuentas por Pagar (CxP).
   - **Motor Automático de Diferencial Cambiario:** Al cobrar una CxC o pagar una CxP a una tasa BCV distinta a la de emisión, calcula y contabiliza automáticamente la Ganancia o Pérdida por Diferencial Cambiario.

6. **Módulo 6 · Contabilidad Automática VEN-NIF & Libros Fiscales**
   - Generación automática de **asientos de partida doble (`Debe === Haber`)** ante cada evento (Venta, Costo de Venta, Compra, Retención, Nota de Crédito, Cobro con Diferencial Cambiario, Nómina).
   - Plan de Cuentas VEN-NIF, Libro Diario, Mayor, Balance de Comprobación, Estado de Resultados, **Libro de Ventas IVA** y **Libro de Compras IVA**.

7. **Módulo 7 · Talento Humano & Nómina Venezuela (LOTTT)**
   - Sueldos base, bonificaciones, Cestaticket, deducciones legales (**SSO 4%, RPE 0.5%, FAOV 1%**, INCES) y asiento contable automático.

8. **Módulo 8 · Copiloto IA + MCP Server Interno**
   - Exposición de herramientas MCP seguras sobre el ERP (`auditar_cumplimiento_seniat`, `analizar_quiebre_inventario`, `calcular_utilidad_y_diferencial`) con respeto a permisos RBAC.

9. **Módulo 9 · Multi-Tenant, RBAC, PWA Offline-First y Auditoría Inmutable**
   - Aislamiento por `tenant_id`, roles granulares por área, Service Workers + IndexedDB para operar sin internet/luz, y bitácora `audit_logs` inmutable con hash.

10. **Módulo 10 (Enterprise 20+ empleados) · Control de Turnos, Horarios y Asistencia LOTTT**
    - Planificador de turnos rotativos (diurno, mixto, nocturno) por sucursal/centro de costo.
    - Fichaje anti-fraude desde PWA (QR dinámico + Geofencing GPS) y **bloqueo operativo** (no permite abrir caja ni mover inventario sin turno activo fichado).
    - Cálculo automático de recargos LOTTT (**Bono Nocturno +30%, Horas Extras +50%, Feriados/Domingos +150%**) inyectados directo a Nómina (M7).

11. **Módulo 11 (Enterprise 20+ empleados) · Motor de Tareas/SLA, Aprobaciones Jerárquicas y Comisiones**
    - Checklists obligatorios por rol al fichar turno + **Conteo Cíclico Ciego ABC** diario en almacén.
    - Flujos encadenados entre áreas (Hand-off): `Venta (M2) → Picking Almacén (SLA) → Delivery con evidencia → Cobranzas (M5)` con escalado automático al supervisor si vence el SLA.
    - **Motor de Aprobaciones Jerárquicas** por monto/acción (Compras, Notas de Crédito, Descuentos, Mermas) y **Centros de Costo** para P&G por sucursal/departamento.
    - **Comisiones automáticas** calculadas únicamente sobre facturas efectivamente cobradas en Tesorería (M5) e inyectadas a Nómina (M7).

12. **Módulo 12 · Marketing, Campañas Publicitarias, Promotores/Influencers & ROI Real**
    - Control financiero de pauta (Meta/TikTok/Google Ads) y pagos/comisiones a promotores por código de referido.
    - **Canje de Mercancía (Barter):** descuenta del Inventario (M1) al costo Kardex y contabiliza como *Gasto de Publicidad* en VEN-NIF (M6) sin inflar ventas falsas.
    - Cálculo en vivo de **ROAS, CAC y Utilidad Neta Real** por campaña.

13. **Módulo 13 (SuperAdmin / DevOps) · Salud del Sistema, Anti-Duplicados y Reporte de Fallas In-App**
    - **Panel de Salud SuperAdmin:** monitoreo de servicios, backups SHA-256, Feature Flags SaaS por empresa y **Idempotencia estricta** (bloqueo de dobles clics / facturas duplicadas).
    - **Botón Global "Reportar Falla" (2 clics desde cualquier rol):** captura automáticamente módulo actual, usuario/rol, tasas BCV USD/EUR, últimos eventos del Event Bus y estado online/offline.
    - **Centro de Alertas Activas con Deep-Links** (badges por módulo y botón directo al descuadre) + **Cron BCV Inteligente** (Lunes–Viernes 5:40–7:00 PM VET con push automático sin recarga manual) + **Cierre de Caja Venezolano completo** (Punto de Venta, Pago Móvil, Efectivo Bs/USD/EUR, Zelle, Binance, Cashea) y **Billetera de Vuelto / Saldo a Favor** (cuenta VEN-NIF `2.1.07`).

---

## FORMATO DE TU RESPUESTA
1. **Resumen del estado actual de mi proyecto** (stack detectado, arquitectura actual y fortalezas).
2. **Tabla de Matriz de Brechas (Gap Analysis)** evaluando Capa 0 + Módulos 1 al 13 (Core + Enterprise + DevOps/Marketing).
3. **Lista priorizada de módulos nuevos y mejoras** que me recomiendas agregar (separando: Crítico Fiscal SENIAT, Administrativo/Caja VE, Automatización Enterprise 20+ empleados, y Marketing/Salud SuperAdmin).
4. **Plan de implementación incremental (Fase 1, Fase 2, Fase 3)** con los archivos exactos que crearías o adaptarías, listo para que yo te diga "Adelante con la Fase 1".
````
