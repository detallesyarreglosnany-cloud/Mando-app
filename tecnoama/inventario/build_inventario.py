"""Genera TECNOAMA_Inventario_Costos_Precios.xlsx (plantilla editable de inventario, costos y precios)."""
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
import sys

OUT = sys.argv[1] if len(sys.argv) > 1 else "TECNOAMA_Inventario_Costos_Precios.xlsx"
N_MAT, N_REC, N_PRO, N_MOV, N_COM = 500, 800, 250, 2000, 500  # filas preparadas con fórmulas

F = "Arial"
INK = "1F2430"
H_FILL = PatternFill("solid", fgColor=INK)
IN_FILL = PatternFill("solid", fgColor="FFF2CC")   # celdas a llenar
FX_FILL = PatternFill("solid", fgColor="F2F2F2")   # automático
EX_FILL = PatternFill("solid", fgColor="FCE4D6")   # ejemplo
thin = Side(style="thin", color="D0D4DA")
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
USD = '"$"#,##0.00;("$"#,##0.00);"-"'
USD4 = '"$"#,##0.0000;("$"#,##0.0000);"-"'
BS = '"Bs "#,##0.00;("Bs "#,##0.00);"-"'
PCT = '0.0%;(0.0%);"-"'
NUM = '#,##0.00;(#,##0.00);"-"'
NUM3 = '#,##0.000;(#,##0.000);"-"'
DATE = "dd/mm/yyyy"

wb = Workbook()
wb.remove(wb.active)


def sheet(name, title, subtitle, headers, widths, color="1F2430"):
    ws = wb.create_sheet(name)
    ws.sheet_properties.tabColor = color
    ws["A1"] = title
    ws["A1"].font = Font(name=F, size=15, bold=True, color=INK)
    ws["A2"] = subtitle
    ws["A2"].font = Font(name=F, size=10, italic=True, color="596070")
    for i, (h, w) in enumerate(zip(headers, widths), start=1):
        c = ws.cell(row=4, column=i, value=h)
        c.font = Font(name=F, bold=True, color="FFFFFF", size=10)
        c.fill = H_FILL
        c.alignment = Alignment(wrap_text=True, vertical="center")
        c.border = BOX
        ws.column_dimensions[c.column_letter].width = w
    ws.row_dimensions[4].height = 42
    ws.freeze_panes = "B5" if name not in ("Parametros",) else "A5"
    ws.auto_filter.ref = f"A4:{ws.cell(row=4, column=len(headers)).column_letter}4"
    return ws


def style_range(ws, r1, r2, cols, kind, fmt=None):
    for r in range(r1, r2 + 1):
        for col in cols:
            c = ws.cell(row=r, column=col)
            c.font = Font(name=F, size=10, color="0000FF" if kind == "in" else "000000")
            c.fill = IN_FILL if kind == "in" else FX_FILL
            c.border = BOX
            if fmt:
                c.number_format = fmt


def put(ws, r, c, v, fmt=None):
    cell = ws.cell(row=r, column=c, value=v)
    if fmt:
        cell.number_format = fmt
    return cell


def dv_list(ws, formula, rng, prompt=None):
    dv = DataValidation(type="list", formula1=formula, allow_blank=True, showErrorMessage=False)
    if prompt:
        dv.promptTitle, dv.prompt, dv.showInputMessage = "Elegir", prompt, True
    ws.add_data_validation(dv)
    dv.add(rng)


# ------------------------------------------------------------------ Parámetros
p = sheet("Parametros", "Parámetros generales",
          "Valores que usan todas las tablas. Cambie aquí y se actualiza todo el libro.",
          ["Parámetro", "Valor", "Nota"], [46, 16, 70], "C2006A")
params = [
    ("Tasa BCV (Bs por 1 USD)", None, NUM, "Actualizar a diario. Se usa para mostrar precios en bolívares.", "TASA"),
    ("IVA", 0.16, PCT, "Fuente: PRO-OPS-001 (16 %).", "IVA"),
    ("Flete y gastos de compra por defecto", 0.05, PCT, "Sugerido. Se aplica si el material no tiene su propio %.", "FLETE"),
    ("Merma por defecto", 0.05, PCT, "Sugerido. Desperdicio de material en producción.", "MERMA"),
    ("Horas productivas del taller al mes", 176, NUM, "Sugerido: 22 días × 8 h. Reparte los gastos fijos por hora.", "HORAS_MES"),
    ("Descuento 12 a 49 unidades", 0.08, PCT, "Sugerido. Escala de mayoreo.", "D12"),
    ("Descuento 50 a 99 unidades", 0.12, PCT, "Sugerido.", "D50"),
    ("Descuento 100 o más unidades", 0.18, PCT, "Sugerido.", "D100"),
    ("Descuento corporativo (contratos, Polar)", 0.20, PCT, "Sugerido. Ajustar por contrato.", "DCORP"),
    ("Margen por defecto", 0.40, PCT, "Margen sobre precio de venta si la línea no tiene uno propio.", "MARGEN"),
    ("Plazo máximo de materiales (días)", 3, NUM, "Fuente: PRO-OPS-001 (72 h).", "PLAZO"),
]
for i, (lab, val, fmt, note, nm) in enumerate(params, start=5):
    put(p, i, 1, lab).font = Font(name=F, size=10)
    c = put(p, i, 2, val, fmt)
    put(p, i, 3, note).font = Font(name=F, size=9, italic=True, color="596070")
    style_range(p, i, i, [2], "in", fmt)
    wb.defined_names[nm] = DefinedName(nm, attr_text=f"Parametros!$B${i}")

r0 = 5 + len(params) + 2
put(p, r0, 1, "Margen por línea de negocio").font = Font(name=F, size=12, bold=True)
for j, h in enumerate(["Línea", "Margen %", "Nota"], start=1):
    c = put(p, r0 + 1, j, h)
    c.font, c.fill, c.border = Font(name=F, bold=True, color="FFFFFF", size=10), H_FILL, BOX
lineas = [("Gran formato", 0.40), ("Sublimación", 0.50), ("Bordado", 0.50), ("Pintura", 0.35),
          ("Herrería y estructuras", 0.35), ("Instalación", 0.30), ("Diseño gráfico", 0.60)]
L1 = r0 + 2
for k, (ln, m) in enumerate(lineas):
    put(p, L1 + k, 1, ln)
    put(p, L1 + k, 2, m, PCT)
    put(p, L1 + k, 3, "Sugerido. Ajustar.").font = Font(name=F, size=9, italic=True, color="596070")
    style_range(p, L1 + k, L1 + k, [1, 2], "in")
    p.cell(row=L1 + k, column=2).number_format = PCT
L2 = L1 + 14  # espacio para agregar líneas
style_range(p, L1 + len(lineas), L2, [1, 2], "in")
for r in range(L1, L2 + 1):
    p.cell(row=r, column=2).number_format = PCT
wb.defined_names["LINEAS"] = DefinedName("LINEAS", attr_text=f"Parametros!$A${L1}:$A${L2}")
wb.defined_names["LINEAS_M"] = DefinedName("LINEAS_M", attr_text=f"Parametros!$B${L1}:$B${L2}")
p.auto_filter.ref = None

# ------------------------------------------------------------------ Proveedores
pv = sheet("Proveedores", "Proveedores",
           "Uno por fila. El código se elige en Materiales; los días de entrega alimentan las alertas de compra.",
           ["Código", "Proveedor", "Rubro", "Ciudad", "Contacto", "Teléfono", "Correo", "Días de entrega",
            "Pedido mínimo", "Condición de pago", "Notas"],
           [11, 28, 22, 16, 20, 16, 24, 11, 16, 18, 34], "596070")
prov = [("PV-01", "Proveedor de pintura", "Pintura", "Otra ciudad", 5, "Tiempo actual 4–5 días"),
        ("PV-02", "Proveedor de gran formato", "Lonas, vinilos, tintas", "", None, ""),
        ("PV-03", "Ferretería / herrería", "Tubos, electrodos, discos", "", None, ""),
        ("PV-04", "Proveedor de sublimación", "Franelas, tazas, papel, tinta", "", None, ""),
        ("PV-05", "Proveedor de bordado", "Hilos, entretelas, agujas", "", None, "")]
style_range(pv, 5, 200, range(1, 12), "in")
for i, (cod, nom, rub, ciu, dias, nota) in enumerate(prov, start=5):
    for col, v in [(1, cod), (2, nom), (3, rub), (4, ciu), (8, dias), (11, nota)]:
        put(pv, i, col, v)

# ------------------------------------------------------------------ Materiales
mh = ["Código", "Categoría", "Material", "Especificación / presentación", "Unidad de compra",
      "Contenido por unidad de compra", "Unidad de consumo", "Costo al mayor USD (por unidad de compra)",
      "Flete y gastos % (vacío = por defecto)", "Costo puesto en sede USD", "Costo por unidad de consumo USD",
      "Merma %", "Costo real por unidad de consumo USD", "Proveedor (código)", "Proveedor",
      "Días de entrega (vacío = del proveedor)", "Stock inicial (unid. consumo)", "Entradas", "Salidas",
      "Ajustes", "Stock actual (unid. consumo)", "Equivale a (unid. compra)", "Stock mínimo (unid. consumo)",
      "Estado", "Valor del inventario USD", "Fecha último precio", "Notas"]
mw = [10, 16, 34, 26, 12, 12, 10, 14, 12, 13, 14, 9, 14, 11, 22, 12, 12, 10, 10, 10, 12, 12, 12, 11, 14, 12, 34]
m = sheet("Materiales", "Inventario de materiales",
          "Llene las celdas amarillas. El costo por m², metro, litro o unidad se calcula solo. Cantidades en unidad de consumo.",
          mh, mw, "0079AD")

MATS = [
    # Gran formato
    ("GF-001", "Gran formato", "Lona frontlit 13 oz", "Rollo 1,60 × 50 m", "Rollo", 80, "m²", 0.08),
    ("GF-002", "Gran formato", "Lona frontlit 13 oz", "Rollo 2,50 × 50 m", "Rollo", 125, "m²", 0.08),
    ("GF-003", "Gran formato", "Lona frontlit 13 oz", "Rollo 3,20 × 50 m", "Rollo", 160, "m²", 0.08),
    ("GF-004", "Gran formato", "Lona frontlit 13 oz", "Rollo 5,00 × 50 m", "Rollo", 250, "m²", 0.08),
    ("GF-005", "Gran formato", "Lona blackout (2 caras)", "Rollo 3,20 × 50 m", "Rollo", 160, "m²", 0.08),
    ("GF-006", "Gran formato", "Lona backlit (luminosos)", "Rollo 3,20 × 50 m", "Rollo", 160, "m²", 0.08),
    ("GF-007", "Gran formato", "Vinilo adhesivo brillante", "Rollo 1,27 × 50 m", "Rollo", 63.5, "m²", 0.10),
    ("GF-008", "Gran formato", "Vinilo adhesivo brillante", "Rollo 1,52 × 50 m", "Rollo", 76, "m²", 0.10),
    ("GF-009", "Gran formato", "Vinilo adhesivo mate", "Rollo 1,52 × 50 m", "Rollo", 76, "m²", 0.10),
    ("GF-010", "Gran formato", "Vinilo transparente", "Rollo 1,52 × 50 m", "Rollo", 76, "m²", 0.10),
    ("GF-011", "Gran formato", "Vinilo microperforado", "Rollo 1,37 × 50 m", "Rollo", 68.5, "m²", 0.10),
    ("GF-012", "Gran formato", "Laminado UV", "Rollo 1,52 × 50 m", "Rollo", 76, "m²", 0.10),
    ("GF-013", "Gran formato", "Tinta eco-solvente cian", "Botella 1 L", "Botella", 1, "L", 0),
    ("GF-014", "Gran formato", "Tinta eco-solvente magenta", "Botella 1 L", "Botella", 1, "L", 0),
    ("GF-015", "Gran formato", "Tinta eco-solvente amarillo", "Botella 1 L", "Botella", 1, "L", 0),
    ("GF-016", "Gran formato", "Tinta eco-solvente negro", "Botella 1 L", "Botella", 1, "L", 0),
    ("GF-017", "Gran formato", "Ojales metálicos con arandela", "Caja 1.000", "Caja", 1000, "und", 0.03),
    ("GF-018", "Gran formato", "Cuerda de nylon", "Rollo 100 m", "Rollo", 100, "m", 0.05),
    ("GF-019", "Gran formato", "Tubo PVC 3/4\" para pendón", "Pieza 6 m", "Pieza", 6, "m", 0.10),
    ("GF-020", "Gran formato", "Terminales para tubo de pendón", "Bolsa 100", "Bolsa", 100, "und", 0),
    ("GF-021", "Gran formato", "Porta-pendón roll-up 0,80 × 2,00", "Unidad", "Unidad", 1, "und", 0),
    ("GF-022", "Gran formato", "Cinta doble faz", "Rollo 50 m", "Rollo", 50, "m", 0.05),
    # Sublimación
    ("SB-001", "Sublimación", "Papel de sublimación", "Rollo 0,61 × 100 m", "Rollo", 61, "m²", 0.08),
    ("SB-002", "Sublimación", "Papel de sublimación A4", "Resma 100 hojas", "Resma", 100, "hoja", 0.05),
    ("SB-003", "Sublimación", "Tinta de sublimación cian", "Botella 1 L", "Botella", 1, "L", 0),
    ("SB-004", "Sublimación", "Tinta de sublimación magenta", "Botella 1 L", "Botella", 1, "L", 0),
    ("SB-005", "Sublimación", "Tinta de sublimación amarillo", "Botella 1 L", "Botella", 1, "L", 0),
    ("SB-006", "Sublimación", "Tinta de sublimación negro", "Botella 1 L", "Botella", 1, "L", 0),
    ("SB-007", "Sublimación", "Franela poliéster blanca adulto S–XL", "Docena", "Docena", 12, "und", 0.02),
    ("SB-008", "Sublimación", "Franela poliéster blanca XXL", "Docena", "Docena", 12, "und", 0.02),
    ("SB-009", "Sublimación", "Franela poliéster blanca niño", "Docena", "Docena", 12, "und", 0.02),
    ("SB-010", "Sublimación", "Chemise poliéster blanca", "Docena", "Docena", 12, "und", 0.02),
    ("SB-011", "Sublimación", "Franela algodón (para bordado)", "Docena", "Docena", 12, "und", 0.02),
    ("SB-012", "Sublimación", "Taza blanca sublimable 11 oz", "Caja 36", "Caja", 36, "und", 0.03),
    ("SB-013", "Sublimación", "Taza mágica 11 oz", "Caja 36", "Caja", 36, "und", 0.03),
    ("SB-014", "Sublimación", "Taza blanca sublimable 15 oz", "Caja 36", "Caja", 36, "und", 0.03),
    ("SB-015", "Sublimación", "Termo de aluminio sublimable 600 ml", "Caja 25", "Caja", 25, "und", 0.02),
    ("SB-016", "Sublimación", "Cinta térmica", "Rollo 33 m", "Rollo", 33, "m", 0.05),
    ("SB-017", "Sublimación", "Gorra sublimable", "Docena", "Docena", 12, "und", 0.02),
    ("SB-018", "Sublimación", "Mousepad sublimable", "Paquete 10", "Paquete", 10, "und", 0.02),
    ("SB-019", "Sublimación", "Vinil textil termotransferible", "Rollo 0,50 × 25 m", "Rollo", 12.5, "m²", 0.10),
    # Bordado
    ("BD-001", "Bordado", "Hilo poliéster para bordar", "Cono 5.000 m", "Cono", 5000, "m", 0.05),
    ("BD-002", "Bordado", "Bobinas prellenadas", "Caja 144", "Caja", 144, "und", 0),
    ("BD-003", "Bordado", "Entretela desprendible (pellón)", "Rollo 0,50 × 100 m", "Rollo", 50, "m²", 0.10),
    ("BD-004", "Bordado", "Entretela termofusible", "Rollo 0,50 × 100 m", "Rollo", 50, "m²", 0.10),
    ("BD-005", "Bordado", "Agujas para bordadora", "Caja 100", "Caja", 100, "und", 0),
    # Pintura
    ("PT-001", "Pintura", "Pintura látex exterior", "Galón", "Galón", 3.785, "L", 0.05),
    ("PT-002", "Pintura", "Pintura látex exterior", "Cuñete 4 galones", "Cuñete", 15.14, "L", 0.05),
    ("PT-003", "Pintura", "Esmalte sintético", "Galón", "Galón", 3.785, "L", 0.05),
    ("PT-004", "Pintura", "Fondo anticorrosivo", "Galón", "Galón", 3.785, "L", 0.05),
    ("PT-005", "Pintura", "Fondo sellador para pared", "Galón", "Galón", 3.785, "L", 0.05),
    ("PT-006", "Pintura", "Thinner / diluyente", "Galón", "Galón", 3.785, "L", 0),
    ("PT-007", "Pintura", "Masilla / empaste", "Galón", "Galón", 3.785, "L", 0.05),
    ("PT-008", "Pintura", "Rodillo 9\"", "Unidad", "Unidad", 1, "und", 0),
    ("PT-009", "Pintura", "Brocha 3\"", "Unidad", "Unidad", 1, "und", 0),
    ("PT-010", "Pintura", "Lija (pliego)", "Paquete 50", "Paquete", 50, "und", 0),
    ("PT-011", "Pintura", "Cinta de enmascarar", "Rollo 40 m", "Rollo", 40, "m", 0.05),
    ("PT-012", "Pintura", "Pintura en aerosol", "Lata", "Lata", 1, "und", 0),
    # Herrería
    ("HR-001", "Herrería", "Tubo estructural 1\" × 1\"", "Pieza 6 m", "Pieza", 6, "m", 0.08),
    ("HR-002", "Herrería", "Tubo estructural 2\" × 1\"", "Pieza 6 m", "Pieza", 6, "m", 0.08),
    ("HR-003", "Herrería", "Tubo estructural 2\" × 2\"", "Pieza 6 m", "Pieza", 6, "m", 0.08),
    ("HR-004", "Herrería", "Tubo estructural 40 × 40 mm", "Pieza 6 m", "Pieza", 6, "m", 0.08),
    ("HR-005", "Herrería", "Ángulo 1\" × 1/8\"", "Pieza 6 m", "Pieza", 6, "m", 0.08),
    ("HR-006", "Herrería", "Platina 1\" × 1/8\"", "Pieza 6 m", "Pieza", 6, "m", 0.08),
    ("HR-007", "Herrería", "Lámina galvanizada cal. 24", "Lámina 1,22 × 2,44 m", "Lámina", 2.977, "m²", 0.10),
    ("HR-008", "Herrería", "Electrodo 6013 1/8\"", "Caja 5 kg", "Caja", 5, "kg", 0.05),
    ("HR-009", "Herrería", "Electrodo 7018 1/8\"", "Caja 5 kg", "Caja", 5, "kg", 0.05),
    ("HR-010", "Herrería", "Alambre MIG 0,8 mm", "Rollo 15 kg", "Rollo", 15, "kg", 0.05),
    ("HR-011", "Herrería", "Disco de corte 4½\"", "Caja 25", "Caja", 25, "und", 0),
    ("HR-012", "Herrería", "Disco de desbaste 4½\"", "Caja 25", "Caja", 25, "und", 0),
    ("HR-013", "Herrería", "Disco flap 4½\"", "Caja 10", "Caja", 10, "und", 0),
    ("HR-014", "Herrería", "Disco de corte 14\" (tronzadora)", "Unidad", "Unidad", 1, "und", 0),
    ("HR-015", "Herrería", "Tornillo autoperforante 1\"", "Caja 100", "Caja", 100, "und", 0.05),
    ("HR-016", "Herrería", "Taco plástico con tornillo", "Caja 100", "Caja", 100, "und", 0.05),
    ("HR-017", "Herrería", "Perno de expansión 3/8\"", "Caja 50", "Caja", 50, "und", 0.02),
    ("HR-018", "Herrería", "Varilla roscada 3/8\"", "Pieza 1 m", "Pieza", 1, "m", 0.05),
    ("HR-019", "Herrería", "Broca para concreto 3/8\"", "Unidad", "Unidad", 1, "und", 0),
    # Instalación y seguridad
    ("IN-001", "Instalación", "Silicón / sellador", "Tubo 280 ml", "Tubo", 1, "und", 0),
    ("IN-002", "Instalación", "Precintos plásticos", "Bolsa 100", "Bolsa", 100, "und", 0.05),
    ("IN-003", "Instalación", "Tornillería variada", "Caja 100", "Caja", 100, "und", 0.05),
    ("IN-004", "Instalación", "Guantes de trabajo", "Docena de pares", "Docena", 12, "par", 0),
    ("IN-005", "Instalación", "Lentes de seguridad", "Unidad", "Unidad", 1, "und", 0),
    ("IN-006", "Instalación", "Alquiler de andamio", "Por día", "Día", 1, "día", 0),
    ("IN-007", "Instalación", "Combustible", "Litro", "Litro", 1, "L", 0),
]

R1, RN = 5, 4 + N_MAT
style_range(m, R1, RN, [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 14, 16, 17, 23, 26, 27], "in")
style_range(m, R1, RN, [10, 11, 13, 15, 18, 19, 20, 21, 22, 24, 25], "fx")
for i, (cod, cat, mat, esp, uc, cont, ucons, merma) in enumerate(MATS, start=R1):
    for col, v in [(1, cod), (2, cat), (3, mat), (4, esp), (5, uc), (6, cont), (7, ucons), (12, merma)]:
        put(m, i, col, v)
for r in range(R1, RN + 1):
    m[f"J{r}"] = f'=IF(H{r}="","",H{r}*(1+IF(I{r}="",FLETE,I{r})))'
    m[f"K{r}"] = f'=IF(OR(J{r}="",F{r}="",F{r}=0),"",J{r}/F{r})'
    m[f"M{r}"] = f'=IF(K{r}="","",K{r}*(1+IF(L{r}="",MERMA,L{r})))'
    m[f"O{r}"] = f'=IF(N{r}="","",IFERROR(INDEX(Proveedores!$B$5:$B$200,MATCH(N{r},Proveedores!$A$5:$A$200,0)),"No existe"))'
    m[f"R{r}"] = f'=IF($A{r}="","",SUMIFS(Movimientos!$E$5:$E${4+N_MOV},Movimientos!$B$5:$B${4+N_MOV},$A{r},Movimientos!$D$5:$D${4+N_MOV},"Entrada"))'
    m[f"S{r}"] = f'=IF($A{r}="","",SUMIFS(Movimientos!$E$5:$E${4+N_MOV},Movimientos!$B$5:$B${4+N_MOV},$A{r},Movimientos!$D$5:$D${4+N_MOV},"Salida"))'
    m[f"T{r}"] = f'=IF($A{r}="","",SUMIFS(Movimientos!$E$5:$E${4+N_MOV},Movimientos!$B$5:$B${4+N_MOV},$A{r},Movimientos!$D$5:$D${4+N_MOV},"Ajuste"))'
    m[f"U{r}"] = f'=IF(A{r}="","",N(Q{r})+R{r}-S{r}+T{r})'
    m[f"V{r}"] = f'=IF(OR(U{r}="",F{r}="",F{r}=0),"",U{r}/F{r})'
    m[f"X{r}"] = f'=IF(OR(A{r}="",W{r}=""),"",IF(U{r}<=W{r},"REPONER","OK"))'
    m[f"Y{r}"] = f'=IF(OR(U{r}="",K{r}=""),"",U{r}*K{r})'
    for col, fmt in [(8, USD), (9, PCT), (10, USD), (11, USD4), (12, PCT), (13, USD4), (25, USD), (26, DATE),
                     (6, NUM), (17, NUM), (18, NUM), (19, NUM), (20, NUM), (21, NUM), (22, NUM), (23, NUM)]:
        m.cell(row=r, column=col).number_format = fmt
# ejemplo
put(m, 7, 8, 180, USD)
put(m, 7, 14, "PV-02")
put(m, 7, 17, 120, NUM)
put(m, 7, 23, 80, NUM)
put(m, 7, 27, "EJEMPLO: reemplace costo, stock y proveedor con sus datos reales.")
for col in (8, 14, 17, 23, 27):
    m.cell(row=7, column=col).fill = EX_FILL
m["H4"].comment = Comment("Lo que pagó al mayor por UNA unidad de compra (un rollo, un galón, una caja).", "TECNOAMA")
m["K4"].comment = Comment("Costo por m², metro, litro, kg o unidad: es lo que se usa en presupuestos y recetas.", "TECNOAMA")
m["F4"].comment = Comment("Cuántas unidades de consumo trae la unidad de compra. Ej.: rollo 3,20 × 50 m = 160 m²; galón = 3,785 L.", "TECNOAMA")
dv_list(m, f"=Proveedores!$A$5:$A$200", f"N{R1}:N{RN}", "Código del proveedor")
dv_list(m, '"Gran formato,Sublimación,Bordado,Pintura,Herrería,Instalación,Otros"', f"B{R1}:B{RN}")
m.conditional_formatting.add(f"X{R1}:X{RN}", FormulaRule(formula=[f'X{R1}="REPONER"'],
                             font=Font(name=F, bold=True, color="C2006A")))
m.conditional_formatting.add(f"O{R1}:O{RN}", FormulaRule(formula=[f'O{R1}="No existe"'],
                             font=Font(name=F, bold=True, color="C2006A")))
wb.defined_names["MAT_COD"] = DefinedName("MAT_COD", attr_text=f"Materiales!$A${R1}:$A${RN}")

# ------------------------------------------------------------------ Mano de obra
mo = sheet("Mano_de_obra", "Mano de obra",
           "Costo por día de cada rol. El costo por hora se usa en el costeo de productos.",
           ["Rol", "Costo por día USD", "Horas por día", "Costo por hora USD", "Rendimiento de referencia", "Notas"],
           [28, 14, 12, 14, 36, 34], "1D7A4A")
roles = [("Instalador", "m² de lona o vinilo por hora"), ("Ayudante", ""), ("Soldador / herrero", "m de estructura por hora"),
         ("Pintor", "m² por hora por mano"), ("Diseñador gráfico", "diseños por día"),
         ("Operador de gran formato", "m² impresos por hora"), ("Operador de sublimación", "piezas por hora"),
         ("Operador de bordadora", "miles de puntadas por hora"), ("Chofer", "")]
style_range(mo, 5, 60, [1, 2, 3, 5, 6], "in")
style_range(mo, 5, 60, [4], "fx", USD)
for i, (rol, ref) in enumerate(roles, start=5):
    put(mo, i, 1, rol); put(mo, i, 3, 8); put(mo, i, 5, ref)
for r in range(5, 61):
    mo[f"D{r}"] = f'=IF(OR(B{r}="",C{r}="",C{r}=0),"",B{r}/C{r})'
    mo.cell(row=r, column=2).number_format = USD
wb.defined_names["ROLES"] = DefinedName("ROLES", attr_text="Mano_de_obra!$A$5:$A$60")

# ------------------------------------------------------------------ Gastos fijos
gf = sheet("Gastos_fijos", "Gastos fijos mensuales",
           "Se reparten por hora productiva y se suman al costo de cada producto (indirectos).",
           ["Concepto", "Monto mensual USD", "Notas"], [40, 16, 50], "596070")
gastos = ["Alquiler del local", "Electricidad", "Agua", "Internet y teléfono", "Sueldos administrativos fijos",
          "Depreciación impresora de gran formato", "Depreciación plancha, bordadora y equipos", "Mantenimiento de equipos",
          "Transporte y vehículo", "Software y licencias", "Contabilidad y trámites", "Otros"]
style_range(gf, 5, 40, [1, 2, 3], "in", None)
for i, g in enumerate(gastos, start=5):
    put(gf, i, 1, g)
for r in range(5, 41):
    gf.cell(row=r, column=2).number_format = USD
put(gf, 42, 1, "Total gastos fijos al mes").font = Font(name=F, bold=True)
put(gf, 42, 2, "=SUM(B5:B40)", USD).font = Font(name=F, bold=True)
put(gf, 43, 1, "Horas productivas al mes (de Parámetros)").font = Font(name=F)
put(gf, 43, 2, "=HORAS_MES", NUM).font = Font(name=F, color="008000")
put(gf, 44, 1, "Costo indirecto por hora de trabajo").font = Font(name=F, bold=True)
put(gf, 44, 2, '=IF(N(B43)=0,0,B42/B43)', USD).font = Font(name=F, bold=True)
for r in (42, 43, 44):
    gf.cell(row=r, column=2).fill = FX_FILL
wb.defined_names["CIND"] = DefinedName("CIND", attr_text="Gastos_fijos!$B$44")

# ------------------------------------------------------------------ Productos y precios (definir antes que recetas para códigos)
PRODS = [
    # cod, línea, producto, unidad, rol prod, h prod, rol inst, h inst, tarifa actual
    ("P-FR-01", "Sublimación", "Franela sublimada, frente tamaño A4", "und", "Operador de sublimación", 0.15, None, None, None),
    ("P-FR-02", "Sublimación", "Franela sublimada completa (frente y espalda A3)", "und", "Operador de sublimación", 0.30, None, None, None),
    ("P-TZ-01", "Sublimación", "Taza blanca 11 oz sublimada", "und", "Operador de sublimación", 0.10, None, None, None),
    ("P-TZ-02", "Sublimación", "Taza mágica 11 oz sublimada", "und", "Operador de sublimación", 0.10, None, None, None),
    ("P-BD-01", "Bordado", "Bordado de logo en pecho (hasta 8.000 puntadas), prenda del cliente", "und", "Operador de bordadora", 0.25, None, None, None),
    ("P-BD-02", "Bordado", "Franela de algodón con logo bordado", "und", "Operador de bordadora", 0.25, None, None, None),
    ("P-PD-01", "Gran formato", "Pendón 0,80 × 1,80 m con tubos y cuerda", "und", "Operador de gran formato", 0.30, None, None, None),
    ("P-PD-02", "Gran formato", "Roll-up 0,80 × 2,00 m con estructura", "und", "Operador de gran formato", 0.40, None, None, None),
    ("P-VL-01", "Gran formato", "Valla: impresión y cambio de lona", "m²", "Operador de gran formato", 0.10, "Instalador", 0.30, 20),
    ("P-VL-02", "Herrería y estructuras", "Valla: lona con estructura nueva", "m²", "Soldador / herrero", 0.80, "Instalador", 0.50, 40),
    ("P-VN-01", "Gran formato", "Vinilo impreso e instalado", "m²", "Operador de gran formato", 0.10, "Instalador", 0.40, 18),
    ("P-MP-01", "Gran formato", "Microperforado impreso e instalado", "m²", "Operador de gran formato", 0.10, "Instalador", 0.30, 20),
    ("P-PI-01", "Pintura", "Pintura de pared exterior, 2 manos", "m²", "Pintor", 0.25, None, None, 12),
    ("P-PI-02", "Pintura", "Pintura de portón y reja (m² visible)", "m²", "Pintor", 0.60, None, None, 12),
    ("P-DG-01", "Diseño gráfico", "Diseño gráfico y montaje anexo", "servicio", "Diseñador gráfico", 1.50, None, None, 20),
]
RECS = {
    "P-FR-01": [("SB-007", 1), ("SB-001", 0.07), ("SB-003", 0.0005), ("SB-004", 0.0005), ("SB-005", 0.0005), ("SB-006", 0.0005)],
    "P-FR-02": [("SB-007", 1), ("SB-001", 0.25), ("SB-003", 0.0015), ("SB-004", 0.0015), ("SB-005", 0.0015), ("SB-006", 0.0015)],
    "P-TZ-01": [("SB-012", 1), ("SB-002", 1), ("SB-003", 0.0003), ("SB-004", 0.0003), ("SB-005", 0.0003), ("SB-006", 0.0003), ("SB-016", 0.3)],
    "P-TZ-02": [("SB-013", 1), ("SB-002", 1), ("SB-003", 0.0003), ("SB-004", 0.0003), ("SB-005", 0.0003), ("SB-006", 0.0003), ("SB-016", 0.3)],
    "P-BD-01": [("BD-001", 45), ("BD-002", 0.1), ("BD-003", 0.02), ("BD-005", 0.02)],
    "P-BD-02": [("SB-011", 1), ("BD-001", 45), ("BD-002", 0.1), ("BD-003", 0.02), ("BD-005", 0.02)],
    "P-PD-01": [("GF-001", 1.6), ("GF-013", 0.005), ("GF-014", 0.005), ("GF-015", 0.005), ("GF-016", 0.005), ("GF-019", 1.7), ("GF-020", 4), ("GF-018", 1.2)],
    "P-PD-02": [("GF-021", 1), ("GF-001", 1.7), ("GF-013", 0.005), ("GF-014", 0.005), ("GF-015", 0.005), ("GF-016", 0.005)],
    "P-VL-01": [("GF-003", 1.1), ("GF-013", 0.003), ("GF-014", 0.003), ("GF-015", 0.003), ("GF-016", 0.003), ("GF-017", 4), ("GF-018", 1), ("IN-002", 2)],
    "P-VL-02": [("GF-003", 1.1), ("GF-013", 0.003), ("GF-014", 0.003), ("GF-015", 0.003), ("GF-016", 0.003), ("GF-017", 4),
                ("HR-001", 3), ("HR-008", 0.08), ("HR-011", 0.15), ("HR-012", 0.05), ("PT-004", 0.12), ("PT-003", 0.1),
                ("HR-015", 8), ("HR-017", 1), ("PT-006", 0.03)],
    "P-VN-01": [("GF-008", 1.1), ("GF-012", 1.1), ("GF-013", 0.003), ("GF-014", 0.003), ("GF-015", 0.003), ("GF-016", 0.003)],
    "P-MP-01": [("GF-011", 1.1), ("GF-013", 0.003), ("GF-014", 0.003), ("GF-015", 0.003), ("GF-016", 0.003)],
    "P-PI-01": [("PT-001", 0.2), ("PT-005", 0.08), ("PT-008", 0.02), ("PT-009", 0.01), ("PT-011", 0.2), ("PT-010", 0.05)],
    "P-PI-02": [("PT-003", 0.43), ("PT-004", 0.22), ("PT-006", 0.08), ("PT-010", 0.2), ("PT-009", 0.03)],
}

pr = sheet("Productos_precios", "Productos, costos y lista de precios",
           "El costo sale de la receta (hoja Recetas) + mano de obra + gastos fijos. El precio sale del margen; las escalas de los descuentos en Parámetros.",
           ["Código", "Línea", "Producto", "Unidad de venta", "Costo materiales USD", "Rol de producción",
            "Horas de producción", "Rol de instalación", "Horas de instalación", "Costo mano de obra USD",
            "Gastos fijos USD", "Costo total USD", "Datos sin precio", "Margen %", "Precio unidad USD",
            "Precio 12 a 49 USD", "Precio 50 a 99 USD", "Precio 100+ USD", "Precio corporativo USD",
            "Precio unidad Bs", "Precio unidad con IVA USD", "Tarifa actual (Polar) USD", "Margen real con tarifa actual", "Estado"],
           [10, 18, 44, 10, 13, 22, 10, 16, 10, 13, 12, 13, 10, 10, 13, 13, 13, 13, 13, 14, 13, 13, 13, 22], "C2006A")
P1, PN = 5, 4 + N_PRO
style_range(pr, P1, PN, [1, 2, 3, 4, 6, 7, 8, 9, 14, 22], "in")
style_range(pr, P1, PN, [5, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 23, 24], "fx")
RC = f"Recetas!$A$5:$A${4+N_REC}"
for i, (cod, ln, nom, u, rp, hp, ri, hi, tar) in enumerate(PRODS, start=P1):
    for col, v in [(1, cod), (2, ln), (3, nom), (4, u), (6, rp), (7, hp), (8, ri), (9, hi), (22, tar)]:
        put(pr, i, col, v)
MO_A, MO_B, MO_D = "Mano_de_obra!$A$5:$A$60", "Mano_de_obra!$B$5:$B$60", "Mano_de_obra!$D$5:$D$60"
for r in range(P1, PN + 1):
    pr[f"E{r}"] = f'=IF(A{r}="","",SUMIFS(Recetas!$H$5:$H${4+N_REC},{RC},A{r}))'
    hr = lambda rol, h: f'IF(OR({rol}{r}="",{h}{r}=""),0,{h}{r}*N(IFERROR(INDEX({MO_D},MATCH({rol}{r},{MO_A},0)),0)))'
    pr[f"J{r}"] = f'=IF(A{r}="","",{hr("F","G")}+{hr("H","I")})'
    pr[f"K{r}"] = f'=IF(A{r}="","",(N(G{r})+N(I{r}))*CIND)'
    pr[f"L{r}"] = f'=IF(A{r}="","",E{r}+J{r}+K{r})'
    miss = lambda rol: f'IF({rol}{r}="",0,IF(N(IFERROR(INDEX({MO_B},MATCH({rol}{r},{MO_A},0)),0))=0,1,0))'
    pr[f"M{r}"] = (f'=IF(A{r}="","",COUNTIFS({RC},A{r},Recetas!$G$5:$G${4+N_REC},"")'
                   f'+{miss("F")}+{miss("H")}+IF(CIND=0,1,0))')
    pr[f"N{r}"] = f'=IF(A{r}="","",IFERROR(INDEX(LINEAS_M,MATCH(B{r},LINEAS,0)),MARGEN))'
    pr[f"O{r}"] = f'=IF(OR(A{r}="",N{r}>=1),"",L{r}/(1-N{r}))'
    pr[f"P{r}"] = f'=IF(O{r}="","",O{r}*(1-D12))'
    pr[f"Q{r}"] = f'=IF(O{r}="","",O{r}*(1-D50))'
    pr[f"R{r}"] = f'=IF(O{r}="","",O{r}*(1-D100))'
    pr[f"S{r}"] = f'=IF(O{r}="","",O{r}*(1-DCORP))'
    pr[f"T{r}"] = f'=IF(OR(O{r}="",N(TASA)=0),"",O{r}*TASA)'
    pr[f"U{r}"] = f'=IF(O{r}="","",O{r}*(1+IVA))'
    pr[f"W{r}"] = f'=IF(OR(V{r}="",A{r}=""),"",(V{r}-L{r})/V{r})'
    pr[f"X{r}"] = (f'=IF(A{r}="","",IF(M{r}>0,"Faltan "&M{r}&" precios",'
                   f'IF(AND(V{r}<>"",W{r}<N{r}),"Tarifa bajo el margen","OK")))')
    for col, fmt in [(5, USD), (7, NUM), (9, NUM), (10, USD), (11, USD), (12, USD), (14, PCT), (15, USD), (16, USD),
                     (17, USD), (18, USD), (19, USD), (20, BS), (21, USD), (22, USD), (23, PCT)]:
        pr.cell(row=r, column=col).number_format = fmt
    pr.cell(row=r, column=14).font = Font(name=F, size=10, color="000000")
pr["N4"].comment = Comment("Viene del margen de la línea en Parámetros. Puede escribir encima otro % para un producto.", "TECNOAMA")
pr["O4"].comment = Comment("Precio = costo total / (1 − margen). El margen es sobre el precio de venta.", "TECNOAMA")
pr["V4"].comment = Comment("Fuente: PRO-OPS-001 (tarifas USD/m² sin IVA). Sirve para ver si la tarifa actual cubre el costo.", "TECNOAMA")
dv_list(pr, "=LINEAS", f"B{P1}:B{PN}")
dv_list(pr, "=ROLES", f"F{P1}:F{PN}")
dv_list(pr, "=ROLES", f"H{P1}:H{PN}")
for rng in (f"X{P1}:X{PN}",):
    pr.conditional_formatting.add(rng, FormulaRule(formula=[f'LEFT(X{P1},5)="Falta"'], font=Font(name=F, color="C2006A", bold=True)))
    pr.conditional_formatting.add(rng, FormulaRule(formula=[f'X{P1}="Tarifa bajo el margen"'], font=Font(name=F, color="C2006A", bold=True)))
    pr.conditional_formatting.add(rng, FormulaRule(formula=[f'X{P1}="OK"'], font=Font(name=F, color="1D7A4A", bold=True)))

# ------------------------------------------------------------------ Recetas
rc = sheet("Recetas", "Recetas de productos (qué consume cada producto)",
           "Una fila por material. Cantidad por UNA unidad de venta (una franela, un m² de valla). Cantidades sugeridas: ajústelas a su experiencia.",
           ["Código producto", "Producto", "Código material", "Material", "Cantidad por unidad de venta",
            "Unidad", "Costo real por unidad USD", "Costo de la línea USD", "Nota"],
           [14, 40, 13, 36, 14, 9, 14, 14, 36], "0079AD")
C1, CN = 5, 4 + N_REC
style_range(rc, C1, CN, [1, 3, 5, 9], "in")
style_range(rc, C1, CN, [2, 4, 6, 7, 8], "fx")
row = C1
for cod, items in RECS.items():
    for mc, q in items:
        put(rc, row, 1, cod); put(rc, row, 3, mc); put(rc, row, 5, q)
        row += 1
PA, PC = f"Productos_precios!$A${P1}:$A${PN}", f"Productos_precios!$C${P1}:$C${PN}"
MA = f"Materiales!$A${R1}:$A${RN}"
for r in range(C1, CN + 1):
    rc[f"B{r}"] = f'=IF(A{r}="","",IFERROR(INDEX({PC},MATCH(A{r},{PA},0)),"Producto no existe"))'
    rc[f"D{r}"] = f'=IF(C{r}="","",IFERROR(INDEX(Materiales!$C${R1}:$C${RN},MATCH(C{r},{MA},0))&" · "&INDEX(Materiales!$D${R1}:$D${RN},MATCH(C{r},{MA},0)),"Material no existe"))'
    rc[f"F{r}"] = f'=IF(C{r}="","",IFERROR(INDEX(Materiales!$G${R1}:$G${RN},MATCH(C{r},{MA},0)),""))'
    rc[f"G{r}"] = f'=IF(C{r}="","",IFERROR(INDEX(Materiales!$M${R1}:$M${RN},MATCH(C{r},{MA},0)),""))'
    rc[f"H{r}"] = f'=IF(OR(E{r}="",G{r}=""),0,E{r}*G{r})'
    rc.cell(row=r, column=5).number_format = '#,##0.0000;-#,##0.0000;"-"'
    rc.cell(row=r, column=7).number_format = USD4
    rc.cell(row=r, column=8).number_format = USD4
dv_list(rc, f"=Productos_precios!$A${P1}:$A${PN}", f"A{C1}:A{CN}", "Código del producto")
dv_list(rc, "=MAT_COD", f"C{C1}:C{CN}", "Código del material")
rc.conditional_formatting.add(f"B{C1}:D{CN}", FormulaRule(formula=[f'RIGHT(B{C1},9)="no existe"'], font=Font(name=F, color="C2006A", bold=True)))

# ------------------------------------------------------------------ Movimientos
mv = sheet("Movimientos", "Entradas y salidas de inventario",
           "Cada compra recibida (Entrada), consumo en una orden de trabajo (Salida) o conteo físico (Ajuste, puede ser negativo). Cantidad en unidad de consumo.",
           ["Fecha", "Código material", "Material", "Tipo", "Cantidad (unid. consumo)", "Unidad",
            "Expediente / orden de trabajo", "Responsable", "Nota"], [12, 13, 40, 11, 13, 9, 22, 18, 34], "1D7A4A")
style_range(mv, 5, 4 + N_MOV, [1, 2, 4, 5, 7, 8, 9], "in")
style_range(mv, 5, 4 + N_MOV, [3, 6], "fx")
for r in range(5, 5 + N_MOV):
    mv[f"C{r}"] = f'=IF(B{r}="","",IFERROR(INDEX(Materiales!$C${R1}:$C${RN},MATCH(B{r},{MA},0)),"Material no existe"))'
    mv[f"F{r}"] = f'=IF(B{r}="","",IFERROR(INDEX(Materiales!$G${R1}:$G${RN},MATCH(B{r},{MA},0)),""))'
    mv.cell(row=r, column=1).number_format = DATE
    mv.cell(row=r, column=5).number_format = NUM
dv_list(mv, '"Entrada,Salida,Ajuste"', f"D5:D{4+N_MOV}")
dv_list(mv, "=MAT_COD", f"B5:B{4+N_MOV}")

# ------------------------------------------------------------------ Compras
cp = sheet("Compras", "Compras y pedidos en tránsito",
           "Controla el plazo de 72 h del protocolo: la llegada estimada sale de los días de entrega del material o del proveedor.",
           ["Fecha de pedido", "Código material", "Material", "Cantidad (unid. compra)", "Unidad de compra",
            "Proveedor", "Días de entrega", "Llegada estimada", "Fecha recibido", "Estado", "Costo estimado USD",
            "Expediente / orden de trabajo", "Nota"], [12, 13, 36, 12, 11, 22, 10, 12, 12, 16, 13, 22, 30], "596070")
style_range(cp, 5, 4 + N_COM, [1, 2, 4, 9, 12, 13], "in")
style_range(cp, 5, 4 + N_COM, [3, 5, 6, 7, 8, 10, 11], "fx")
for r in range(5, 5 + N_COM):
    look = lambda col: f'INDEX(Materiales!${col}${R1}:${col}${RN},MATCH(B{r},{MA},0))'
    cp[f"C{r}"] = f'=IF(B{r}="","",IFERROR({look("C")},"Material no existe"))'
    cp[f"E{r}"] = f'=IF(B{r}="","",IFERROR({look("E")},""))'
    cp[f"F{r}"] = f'=IF(B{r}="","",IFERROR({look("O")},""))'
    cp[f"G{r}"] = (f'=IF(B{r}="","",IFERROR(IF({look("P")}<>"",{look("P")},'
                   f'INDEX(Proveedores!$H$5:$H$200,MATCH({look("N")},Proveedores!$A$5:$A$200,0))),""))')
    cp[f"H{r}"] = f'=IF(OR(A{r}="",G{r}=""),"",A{r}+G{r})'
    cp[f"J{r}"] = (f'=IF(B{r}="","",IF(I{r}<>"","Recibido",IF(H{r}="","Sin plazo",'
                   f'IF(TODAY()>H{r},"ATRASADO",IF(H{r}-A{r}>PLAZO,"Excede 72 h","En tránsito")))))')
    cp[f"K{r}"] = f'=IF(OR(B{r}="",D{r}=""),"",IFERROR(D{r}*{look("J")},""))'
    for col, fmt in [(1, DATE), (8, DATE), (9, DATE), (4, NUM), (7, NUM), (11, USD)]:
        cp.cell(row=r, column=col).number_format = fmt
dv_list(cp, "=MAT_COD", f"B5:B{4+N_COM}")
cp.conditional_formatting.add(f"J5:J{4+N_COM}", FormulaRule(formula=['OR(J5="ATRASADO",J5="Excede 72 h")'], font=Font(name=F, color="C2006A", bold=True)))

# ------------------------------------------------------------------ Colores de marca
cm = sheet("Colores_marca", "Biblioteca de colores de marca",
           "Un color, un registro: el mismo código para pantalla, impresión y pintura. Los colores recurrentes llevan stock mínimo de pintura.",
           ["Cliente / marca", "Nombre del color", "HEX (pantalla)", "Pantone", "CMYK de impresión", "Código de pintura del proveedor",
            "Proveedor de pintura (código)", "Acabado", "Stock mínimo (galones)", "Stock actual (galones)", "Estado", "Notas"],
           [20, 20, 12, 12, 16, 18, 14, 12, 12, 12, 11, 30], "C2006A")
style_range(cm, 5, 200, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12], "in")
style_range(cm, 5, 200, [11], "fx")
for r in range(5, 201):
    cm[f"K{r}"] = f'=IF(OR(B{r}="",I{r}=""),"",IF(N(J{r})<=I{r},"PEDIR","OK"))'
dv_list(cm, '"Mate,Satinado,Brillante,Semibrillante"', "H5:H200")
dv_list(cm, "=Proveedores!$A$5:$A$200", "G5:G200")
cm.conditional_formatting.add("K5:K200", FormulaRule(formula=['K5="PEDIR"'], font=Font(name=F, color="C2006A", bold=True)))

# ------------------------------------------------------------------ Equipos
eq = sheet("Equipos", "Equipos de producción",
           "Define las medidas máximas que el sistema respeta al preparar archivos (ancho útil de impresión, área de plancha, bastidores).",
           ["Equipo", "Marca y modelo", "Ancho útil / área máxima", "Tintas o consumibles", "Velocidad", "Programa (RIP / software)",
            "Valor de compra USD", "Vida útil (meses)", "Depreciación mensual USD", "Notas"],
           [30, 22, 20, 22, 14, 20, 13, 11, 14, 30], "1D7A4A")
equipos = ["Impresora de gran formato", "Plotter de corte", "Impresora de sublimación", "Plancha transfer textil",
           "Plancha para tazas", "Bordadora", "Soldadora", "Amoladora / esmeril", "Tronzadora", "Compresor y pistola",
           "Andamio", "Escalera", "Vehículo"]
style_range(eq, 5, 60, [1, 2, 3, 4, 5, 6, 7, 8, 10], "in")
style_range(eq, 5, 60, [9], "fx", USD)
for i, e in enumerate(equipos, start=5):
    put(eq, i, 1, e)
for r in range(5, 61):
    eq[f"I{r}"] = f'=IF(OR(G{r}="",H{r}="",H{r}=0),"",G{r}/H{r})'
    eq.cell(row=r, column=7).number_format = USD
put(eq, 62, 1, "Total depreciación mensual (llévelo a Gastos fijos)").font = Font(name=F, bold=True)
put(eq, 62, 9, "=SUM(I5:I60)", USD).font = Font(name=F, bold=True)

# ------------------------------------------------------------------ Instrucciones (primera hoja)
ins = wb.create_sheet("Instrucciones", 0)
ins.sheet_properties.tabColor = "FFD400"
ins.column_dimensions["A"].width = 24
ins.column_dimensions["B"].width = 100
ins["A1"] = "TECNOAMA · Inventario, costos y precios"
ins["A1"].font = Font(name=F, size=18, bold=True, color=INK)
ins["A2"] = "Plantilla para cerrar el costo real de cada material y fijar precios por unidad, por m² y corporativos. Base de datos del sistema que se va a desarrollar."
ins["A2"].font = Font(name=F, size=10, italic=True, color="596070")
rows = [
    ("Cómo se lee", None),
    ("Amarillo", "Celdas para llenar o corregir (texto azul)."),
    ("Gris", "Cálculo automático. No escribir encima."),
    ("Salmón", "Ejemplo (Materiales, fila GF-003). Reemplácelo con su dato real."),
    ("Orden sugerido", None),
    ("1. Parametros", "Tasa BCV, IVA, flete por defecto, merma, escalas de descuento y margen por línea."),
    ("2. Proveedores", "Quién vende qué, ciudad y días reales de entrega (la pintura hoy tarda 4–5 días)."),
    ("3. Materiales", "Costo al mayor por rollo, galón, caja o pieza. El sistema saca el costo por m², metro, litro, kg o unidad, con flete y merma. Ya trae 90 materiales sugeridos: borre los que no use y agregue los que falten."),
    ("4. Mano_de_obra", "Costo por día de cada rol. Se convierte en costo por hora."),
    ("5. Gastos_fijos", "Alquiler, luz, sueldos fijos, depreciación. Se reparten por hora de trabajo."),
    ("6. Recetas", "Qué consume cada producto por unidad de venta: incluye electrodos, discos, tornillos y tinta. Cantidades sugeridas: ajústelas."),
    ("7. Productos_precios", "Costo total, precio unitario, escalas 12+, 50+, 100+, corporativo, en Bs y con IVA. Compara contra la tarifa actual de Polar y avisa si queda bajo el margen."),
    ("8. Movimientos", "Entradas, salidas y ajustes. El stock de Materiales se actualiza solo y marca REPONER."),
    ("9. Compras", "Pedidos en tránsito con llegada estimada y alerta de atraso o de más de 72 h."),
    ("10. Colores_marca", "Colores de cada cliente con su HEX, Pantone, CMYK y código de pintura; stock mínimo de los recurrentes."),
    ("11. Equipos", "Medidas máximas de impresión y depreciación mensual."),
    ("Agregar y quitar", None),
    ("Filas", "Escriba en la siguiente fila vacía: las fórmulas ya están preparadas (500 materiales, 800 líneas de receta, 250 productos, 2.000 movimientos, 500 compras)."),
    ("Productos nuevos", "1) Agréguelo en Productos_precios con un código nuevo. 2) En Recetas, una fila por material con ese código. El precio aparece solo."),
    ("Tablas nuevas", "Clic derecho en una pestaña › Mover o copiar › Crear una copia; borre las filas y cambie los títulos. Para quitar una tabla, elimine la pestaña (no elimine las que usan otras: Parametros, Materiales, Mano_de_obra, Gastos_fijos, Recetas, Productos_precios, Movimientos, Proveedores)."),
    ("Códigos", "No repita códigos y no los cambie si ya se usan en Recetas o Movimientos. Use prefijos: GF gran formato, SB sublimación, BD bordado, PT pintura, HR herrería, IN instalación."),
    ("Fórmula del precio", "Precio = costo total ÷ (1 − margen). Costo total = materiales con flete y merma + mano de obra + gastos fijos por hora."),
    ("Fuentes", "Tarifas Polar, IVA y plazo de 72 h: PRO-OPS-001 v01 (05/12/2026). Contenidos por rollo y cantidades de recetas: valores típicos del oficio, a confirmar por TECNOAMA."),
]
r = 4
for a, b in rows:
    ca = ins.cell(row=r, column=1, value=a)
    if b is None:
        ca.font = Font(name=F, size=12, bold=True, color=INK)
        r += 1
        continue
    ca.font = Font(name=F, size=10, bold=True)
    cb = ins.cell(row=r, column=2, value=b)
    cb.font = Font(name=F, size=10)
    cb.alignment = Alignment(wrap_text=True, vertical="top")
    ca.alignment = Alignment(vertical="top")
    if a == "Amarillo":
        ca.fill = IN_FILL
    if a == "Gris":
        ca.fill = FX_FILL
    if a == "Salmón":
        ca.fill = EX_FILL
    r += 1

for ws in wb.worksheets:
    ws.sheet_view.zoomScale = 100
wb.active = 0
wb.save(OUT)
print("ok", OUT)
