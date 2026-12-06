# Plan maestro · Sistema TECNOAMA

Versión 0.1 · 06/12/2026 · Borrador para validar en la visita del 08/12/2026.

## 1. En una frase
Un sistema único (app web instalable en teléfono, tableta y PC) que lleva cada pedido desde que llega (catálogo, WhatsApp o correo) hasta que se cobra: mide, diseña, cotiza con el inventario real, pasa por las aprobaciones, planifica la producción según máquinas y cortes de luz, despacha, descuenta material y muestra dónde se pierde dinero. Todo queda registrado con quién, qué y cuándo.

## 2. Lo que hoy tiene la empresa y lo que le duele

| Área | Hoy | Problema que genera |
|---|---|---|
| Entrada de pedidos | WhatsApp y correo del presidente | Pedidos dispersos; las dos sedes se mezclan; depende de una persona |
| Medición | Boceto a mano en cuaderno | Medidas que no cierran (comprobado: faltan 0,71 m en el frente y 1,36 m en el lateral del boceto de la licorería) |
| Presupuesto | Cálculo manual del administrador | Hasta 2 días; cada trabajo es distinto; se olvidan consumibles |
| Diseño | Diseñador externo, Photoshop, medidas a mano | Costo por diseño, demoras, archivos a otra medida o material |
| Color | Referencia en pantalla | Lo impreso o pintado no coincide |
| Inventario | No existe registro | No se sabe cuánto queda ni cuándo pedir; consumibles pequeños sin control |
| Compras | Proveedores fuera; importación desde EE. UU. | Pintura 4–5 días; importaciones sin soporte fiscal |
| Producción | Sin cola ni capacidad | No se puede prometer fecha; 2 tardes sin luz a la semana |
| Aprobaciones | De palabra | Sin rastro de quién aprobó qué precio o diseño |
| Administración | Planilla amplia con fugas | No se sabe cuánto se vendió por línea, quién debe, ni consumo real vs teórico |
| Dos sedes | Presidente lleva clientes de ambas | Se pierde el control al delegar Puerto Ayacucho |

## 3. Organigrama y permisos

```
Presidencia (ve las 2 sedes, interviene, aprueba excepciones)
  └─ Gerencia de sede (aprueba presupuestos, órdenes y compras)
       └─ Administración (revisa costos, compras, cobranza, notas)
            ├─ Atención al cliente (recibe pedidos, crea expedientes)
            ├─ Diseño (arte final y montajes)
            ├─ Producción: Gran formato · Sublimado · Bordado · Costura · Herrería · Pintura
            ├─ Medición e instalación
            └─ Despacho y repartidores
```

| Acción | Atención | Diseño | Producción | Administración | Gerencia | Presidencia |
|---|---|---|---|---|---|---|
| Crear expediente | ✔ | | | ✔ | ✔ | ✔ |
| Cargar medidas y fotos | ✔ | | Medición ✔ | | ✔ | ✔ |
| Diseñar / versionar arte | | ✔ | | | ver | ver |
| Revisar presupuesto (1.ª verificación) | | | | ✔ | | ✔ |
| Aprobar presupuesto (2.ª verificación) | | | | | ✔ | ✔ |
| Descuento fuera de escala | | | | | hasta tope | ✔ |
| Mover inventario | | | salidas por OT | ✔ | ✔ | ✔ |
| Ver costos y márgenes | | | | ✔ | ✔ | ✔ |

**Bitácora inviolable:** cada acción guarda usuario, rol, sede, fecha y hora, dispositivo, valor anterior y valor nuevo. Nadie la puede borrar, ni la presidencia.

## 4. Módulos

### M1 · Catálogo y configuradores
- Público (para clientes) e interno (para atención). Precio desde la lista de precios real, tiempo estimado de entrega según la cola de producción y escalas al mayor (1, 12+, 50+, 100+, corporativo).
- Un **configurador por familia**, no un producto fijo:
  - **Textil:** prenda (franela, chemise, uniforme, gorra) × tela × talla × técnica (sublimación, estampado directo DTF/DTG, vinil textil, serigrafía, bordado) × zonas (pecho, espalda, manga) × cantidad.
  - **Promocionales:** tazas, termos, mousepads.
  - **Gran formato:** pendón, roll-up, valla, vinilo, microperforado.
  - **Fachadas:** ver M3.
- Pedido al mayor: fecha de entrega calculada y anticipo exigido según monto.

### M2 · Bandeja de pedidos y asistente de correo para presidencia
- Conecta el correo de la presidencia y de la empresa (Gmail o Outlook) con permiso de solo lectura y borradores.
- La IA lee cada correo y propone: **sede** (Puerto Ayacucho o Valencia, por cliente registrado, dirección o ciudad mencionada), **tipo de servicio**, **cantidades, medidas y fechas** encontradas, **cliente nuevo o existente**.
- Botones de un clic: *Crear expediente*, *Enviar a diseño*, *Pedir cotización*, *Borrador de respuesta*. **Nada sale sin que una persona lo apruebe.**
- WhatsApp Business entra a la misma bandeja.
- Resumen diario para el presidente: pedidos nuevos por sede, presupuestos esperando respuesta, cobros pendientes.

### M3 · Levantamiento en tableta y plantillas de fachada
La fachada se arma **sumando elementos**, cada uno con su forma de medir, su receta de materiales y su regla de impresión. Así una valla de ayer y una de hoy usan la misma lógica aunque sean distintas.

| Elemento | Se mide | Se cobra | Materiales típicos |
|---|---|---|---|
| Pared | ancho × alto, descontando vanos | m² | fondo, látex, rodillo, lija |
| Reja | ancho × alto + tipo (barrotes, malla, ornamental) | m² visible | anticorrosivo, esmalte, thinner (factor de superficie por tipo) |
| Portón de lámina | ancho × alto, 1 o 2 caras | m² | anticorrosivo, esmalte |
| Santa María (cortina enrollable) | ancho × alto + ondulado | m² (factor ≈1,15–1,30) | esmalte o vinilo |
| Puerta o vitrina de vidrio | ancho × alto por hoja | m² | vinilo, microperforado, vinilo esmerilado |
| Perfil o marco (aluminio/hierro) | metros lineales | ml | pintura o forrado en vinilo |
| Dintel / friso | ancho × alto | m² | pintura o lona |
| Valla adosada (tubo anclado a pared) | ancho × alto + tipo de pared | m² | lona, tubo, tacos/pernos, ojales |
| Valla con estructura nueva | ancho × alto + altura de montaje | m² | lona, tubos, electrodos, discos, anticorrosivo |
| Valla bandera / saliente | ancho × alto, 1 o 2 caras | m² por cara | lona blackout, estructura |
| Aviso luminoso | ancho × alto × fondo | m² | lona backlit, caja, iluminación |
| Pendón | ancho × alto + acabado (tubos u ojales) | unidad | lona, tubos, terminales, cuerda |

- **Combinaciones guardadas:** "Fachada + portón + valla", "Fachada pared + reja", "Fachada vidrio + vinilo", "Fachada Santa María", "Fachada + perfil", "Fachada + pendón". Se eligen y se ajustan las medidas.
- **Reglas que impiden errores** (ya funcionan en la demo): la suma de tramos debe cerrar con el frente medido; portón + dintel debe dar la altura total; no se cierra el levantamiento sin fotos (frontal, lateral, cinta métrica visible), contacto y medidas.
- **Doble medida en piezas grandes:** si una pieza supera 3 m, se pide una segunda medida y se compara.
- Funciona **sin internet** y sincroniza al volver la señal (clave en Amazonas).

### M4 · Estudio de diseño asistido por IA
**Quién dirige:** el diseñador o diseñadora de TECNOAMA. La IA prepara, propone y revisa; la persona decide y firma el arte final.

1. **Base exacta:** las medidas crean el lienzo de cada pieza en metros reales, con sobrante, paños y resolución del material (sin Photoshop).
2. **Entradas:** foto frontal de la fachada, logo del cliente (si es foto, la IA lo recorta y lo vectoriza), colores de la biblioteca de marca y una referencia de estilo.
3. **Propuesta automática:** la IA genera 2 o 3 variantes con la marca del cliente aplicada a cada elemento (valla, pared, portón) y un **montaje sobre la foto real** ajustando las 4 esquinas de la fachada.
4. **Ajuste humano** en un editor simple: mover, cambiar texto, cambiar color de la biblioteca.
5. **Revisión automática antes de imprimir (preflight):** tamaño = medida aprobada, resolución mínima, texto dentro del margen seguro, colores dentro de lo que el material reproduce, perfil de color correcto.
6. **Arte final** en PDF de impresión con marcas de corte, nombrado con el número del expediente.

**Color exacto:** biblioteca única de colores por cliente (HEX, Pantone, CMYK, código de pintura), perfil de color medido para cada combinación impresora + tinta + material y prueba física de 10 × 10 cm en trabajos grandes.

### M5 · Cotizador
- El presupuesto se arma solo desde las medidas y las recetas: materiales con flete y merma, mano de obra por hora, gastos fijos, margen por línea, IVA y moneda (USD y Bs a tasa BCV).
- Avisa si un material **no alcanza** en inventario y en cuántos días llega.
- Correlativo y versión; cada cambio crea una versión nueva.
- **Doble verificación:** Administración revisa costos → Gerencia aprueba → sale al cliente. Presidencia ve todo y puede intervenir.
- Enlace al cliente para aprobar **total, parcial por ítem o rechazar** (como pide PRO-OPS-001).

### M6 · Producción y capacidad (fecha de entrega real)
- Registro de **cada máquina**: cantidad, modelo, velocidad (m²/h, piezas/h, puntadas/min), ancho útil y si **necesita electricidad**.
- Cada orden se divide en pasos con su tiempo: diseño → impresión → acabado → herrería → pintura → instalación.
- **Calendario laboral real:** horario de la sede, domingos libres, sábados parciales y **cortes de luz martes y viernes de 13:00 a 18:00**. En esas horas el sistema solo asigna tareas manuales: costura a mano, empaque, herrería sin equipo eléctrico, mediciones, instalación, pintura.
- Con esa cola calcula: *"si entra hoy, sale el jueves a las 11:00"*. Se usa en el catálogo, en el presupuesto y para los pedidos al mayor.
- Tablero del día por área: qué hacer, en qué orden y qué está atrasado.

### M7 · Inventario y compras
- La plantilla Excel ya entregada (`inventario/`) es la base de datos inicial: materiales, proveedores, recetas, mano de obra y gastos fijos.
- **Cómo controlar lo pequeño (electrodos, discos, tornillos) sin volverse loco:**
  - **Clasificación ABC.** A = lona, tubos, pintura, franelas: se descuentan por orden de trabajo, al detalle. B = tintas, papel, hilo: por consumo semanal del área. C = discos, electrodos, tornillos, lijas: **no se cuentan por unidad**.
  - **Entrega por cajas al área**: el almacén entrega una caja de discos a herrería y se registra una salida. Cada semana el sistema compara lo **entregado** contra lo que **debió usarse** según las recetas de los trabajos terminados. Si la diferencia pasa de un umbral (p. ej. 15 %), avisa.
  - **Doble caja (kanban):** cada consumible C tiene dos cajas; al abrir la segunda se genera el pedido. Cero conteos diarios.
- Alertas: **queda para X días**, punto de pedido según el tiempo de entrega del proveedor (pintura: pedir con 5 días de margen) y stock mínimo de los colores de marca recurrentes.
- Compras con control 24/48/72 h del protocolo y **costo de importación completo** (factura del proveedor, flete, seguro, aranceles, IVA, agente de aduanas).

### M8 · Despacho, instalación y cierre
- Agenda de cuadrillas y repartidores; ruta del día.
- Fotos antes, durante y después; **conformidad (buena pro) firmada en la tableta**.
- Nota de cobranza y nota de entrega automáticas; queda pendiente de factura.

### M9 · Administración, finanzas y fugas
- **Ventas del día, semana y mes por línea:** franelas, bordado, pendones, vallas, fachadas, tazas.
- Cobros recibidos y **quién debe**, con antigüedad de la deuda (0–30, 31–60, más de 60 días).
- **Detector de fugas** (lo que hoy no se ve):

| Fuga | Cómo la detecta el sistema |
|---|---|
| Material que sale sin orden de trabajo | Toda salida exige expediente u orden de trabajo |
| Consumo real mayor que el teórico | Comparación semanal por área y material |
| Reimpresiones por error | Cada reimpresión se registra con causa y costo |
| Descuentos no autorizados | Precio por debajo de la escala exige aprobación |
| Trabajos entregados sin cobrar | Cruce de entregas contra cobros |
| Tarifas que no cubren el costo | Margen real por producto (p. ej. tarifas Polar) |
| Horas pagadas sin producción | Horas registradas contra órdenes terminadas |
| Compras sin soporte fiscal | Compras sin factura o declaración a nombre de la empresa |

- Integración con la facturación digital del SENIAT (ver `fiscal_importaciones.md`).

### M10 · Dos sedes
- Una sola plataforma con **sede** en cada registro: Puerto Ayacucho y Valencia ven lo suyo; la presidencia ve ambas y el consolidado.
- Inventario por sede y **traslados** entre sedes con su costo de flete.
- Clientes compartidos con sede responsable asignada.

## 5. Seguridad y confiabilidad: que el sistema arroje lo que es

| Riesgo | Control |
|---|---|
| Imprimir a otra medida | El archivo solo se genera desde las medidas aprobadas; el preflight compara tamaño final contra medida + sobrante |
| Imprimir en otro material | La orden lleva el material bloqueado; el operador escanea el **código QR** de la orden y el sistema le entrega el archivo correcto para ese material |
| Imprimir una versión vieja | Solo existe una versión "aprobada por el cliente"; cualquier cambio posterior exige reaprobación |
| Medidas mal tomadas | Validación de sumas, doble medida en piezas grandes, foto con cinta visible |
| Precios desactualizados | Fecha de último precio por material; alerta si pasa de 30 días o si cambia la tasa |
| Alguien cambia un precio o borra un registro | Roles con permisos mínimos y bitácora inviolable |
| Robo de cuenta | Contraseña + segundo factor para gerencia, administración y presidencia |
| Se va la luz o el internet | App sin conexión con sincronización; respaldo diario automático en la nube |
| Correo leído por IA | Permisos mínimos, nada se envía sin aprobación humana, registro de cada acción del asistente |
| Datos de clientes | Cifrado, acceso por sede y rol; cumplimiento de privacidad |

## 6. Tecnología propuesta
- **App web instalable (PWA)**: funciona en teléfono, tableta y PC, sin tienda de apps; trabaja sin conexión.
- **Base de datos en la nube** (PostgreSQL) con reglas de acceso por rol y sede en la propia base de datos.
- **Archivos** (fotos, artes, PDF) en almacenamiento en la nube con versiones.
- **Editor de diseño** en el navegador; gestión de color con perfiles ICC; generación de PDF de impresión en el servidor.
- **IA** para leer correos, vectorizar logos, proponer diseños y montajes sobre foto.
- **Integraciones:** Gmail/Outlook, WhatsApp Business, imprenta digital autorizada para facturas, tasa BCV.

## 7. Números: cómo demostrar el beneficio
No vamos a inventar porcentajes. El lunes medimos la **línea base** y con eso calculamos el beneficio con fórmulas que el cliente puede verificar.

| Indicador | Línea base a medir el lunes | Meta con el sistema | Fórmula del ahorro mensual |
|---|---|---|---|
| Tiempo por presupuesto | horas o días actuales | menos de 1 hora | presupuestos/mes × horas ahorradas × costo hora administración |
| Presupuestos que se pierden por demora | % sin respuesta o rechazados por tiempo | reducir a la mitad | presupuestos recuperados × ticket promedio × margen |
| Costo de diseño externo | USD por diseño × diseños/mes | diseño interno asistido | pago externo − costo interno |
| Errores de medida o material | reimpresiones/mes y su costo | cerca de cero | reimpresiones evitadas × costo promedio |
| Espera de pintura | días por trabajo | 0 días en colores de stock | trabajos acelerados × días ganados |
| Consumo no explicado | aún no medible | visible cada semana | diferencia real − teórico × costo |
| Cobranza | días promedio de cobro | reducir | monto × días ganados × costo del dinero |
| Horas perdidas por cortes de luz | 10 h/semana por máquina eléctrica | reasignadas a tareas manuales | horas recuperadas × costo hora |

Con esos datos, la propuesta mostrará: *"Hoy pierden X USD/mes en estas cinco fugas; el sistema recupera Y USD/mes; se paga en Z meses"*.

## 8. Fases

| Fase | Contenido | Resultado para el cliente |
|---|---|---|
| 0 · Diagnóstico (semana del 08/12) | Visita, línea base, carga de la plantilla de inventario, fotos de máquinas | Informe "lo que tienen vs lo que recibirán" con números |
| 1 · Núcleo Puerto Ayacucho | Expedientes, levantamiento en tableta, plantillas de fachada, inventario, recetas, cotizador, doble aprobación, bitácora | Presupuesto en minutos y control de materiales |
| 2 · Diseño y producción | Estudio de diseño con IA, biblioteca de color, cola de producción con cortes de luz, órdenes con QR, despacho y buena pro | Fecha de entrega real y cero errores de impresión |
| 3 · Administración y crecimiento | Ventas por línea, cobranza, detector de fugas, asistente de correo, catálogo público, facturación digital | Visión del negocio y menos fugas |
| 4 · Sede Valencia | Réplica con su inventario, máquinas y personal; consolidado para presidencia | Una sola empresa en dos sedes |

Las duraciones se fijan después de la Fase 0.

## 9. Lo que necesitamos del cliente
Ver `visitas/2026-12-08_visita_puerto_ayacucho.md`.
