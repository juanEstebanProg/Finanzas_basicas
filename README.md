# Finanzas Personales

> **Una herramienta para tomar control de tu dinero, un registro a la vez.**

Finanzas Personales es una aplicación web progresiva (PWA) pensada para ayudarte a ser consciente de cada peso que entra y sale de tu bolsillo. En el día a día es fácil perder la noción de cuánto se gasta en pequeñas cosas — un café, una recarga, una suscripción olvidada — y al final del mes preguntarse a dónde fue el dinero. Esta app existe para que eso deje de pasar.

No necesita internet después de instalada, no sube tus datos a ningún servidor, y funciona desde el celular como si fuera una app nativa.

---

## Propósito

El objetivo principal no es solo llevar números: es **crear el hábito de registrar**. Cuando ves tus gastos representados en una gráfica, cuando ves cuánto llevas gastado en la quincena, cuando la app te muestra que en 8 meses puedes llegar a tu meta de ahorro — eso cambia la relación que tienes con el dinero.

La app está diseñada para Colombia: usa el formato de números colombiano (puntos para miles, coma para decimales), incluye conceptos como quincenas, tasas de usura, GMF (4×1000), y referencias a leyes como la Ley 546 de 1999 o el Estatuto Tributario.

---

## Estructura del proyecto

```
├── index.html       — Estructura HTML de todas las vistas y modales
├── app.js           — Toda la lógica de la aplicación (sin dependencias externas)
├── styles.css       — Estilos visuales (tema oscuro, responsive)
├── manifest.json    — Configuración PWA para instalación en celular
├── sw.js            — Service worker (modo sin conexión)
├── libs/            — Chart.js y jsPDF guardados localmente (funcionan sin internet)
├── package.json, capacitor.config.json, scripts/ — Empaquetado como APK
└── .github/workflows/build-apk.yml — Construye el APK al publicar un release
```

La aplicación no tiene backend. Todo se guarda en el `localStorage` del navegador. Los datos se pueden exportar e importar en formato JSON para respaldo o migración entre dispositivos.

---

## Módulos y funcionalidades

### 1. Resumen
La pantalla principal de un vistazo.

- **Balance total**: suma de todos los ingresos menos todos los egresos registrados.
- **Tarjetas de resumen**: muestra por separado el total de ingresos, total de egresos, cuánto te deben o prestaste, y cuánto debes o te prestaron.
- **Gráfica de gastos**: visualización interactiva de egresos. Se puede filtrar por mes y agrupar de dos formas:
  - **Por título**: cada movimiento se agrupa por su nombre.
  - **Por categoría**: los egresos se agrupan según la categoría que les hayas asignado, dando una visión más clara de en qué rubros gastas más.
- **Cambiar tipo de gráfica**: alterna entre gráfica de torta (pie) y barras.
- **Exportar / Importar**: guarda todos tus datos en un archivo `.json` o carga uno previamente guardado. Soporta modo "añadir" (combina datos) o "reemplazar" (sustituye todo).

---

### 2. Calendario
El corazón del registro diario.

#### Tres modos de vista
- **Diario**: calendario mensual clásico. Los días con movimientos se resaltan. Al tocar un día se muestran sus movimientos y puedes registrar nuevos.
- **Quincenal**: vista de quincena (del 1 al 15 y del 16 al último día del mes). Muestra el ingreso del período, cuánto se ha gastado y cuánto queda disponible.
- **Mensual**: igual que quincenal pero con el mes completo como unidad.

#### Registro de movimientos
Cada movimiento tiene:
- Fecha
- Tipo: **Ingreso** o **Egreso**
- Categoría y subcategoría (opcional, asignadas por el usuario)
- Título y descripción
- Monto
- Fuente de ingreso (para egresos: a qué fondo de ingreso se carga)

#### Fondos de ingreso
Cuando registras un ingreso, se crea automáticamente un "fondo". Los egresos se descuentan de ese fondo. Si hay varios fondos, el sistema descuenta del más grande primero, o del que elijas manualmente. Esto permite saber exactamente de qué ingreso salió cada gasto.

#### Gastos Fijos
Gastos recurrentes que se repiten cada quincena o cada mes (arriendo, Netflix, servicios públicos, etc.). Se registran una sola vez y el sistema recuerda cuáles ya pagaste en el período actual. Permiten marcar "pagado" uno por uno o pagar todos a la vez.

---

### 3. Deudas
Gestión completa de deudas y préstamos en cuatro categorías:

| Categoría | Descripción |
|-----------|-------------|
| Presté | Yo le presté dinero a alguien. Sale de mi bolsillo, me deben devolver. |
| Me prestaron | Me dieron un préstamo. Entró dinero, tengo que devolver. |
| Me deben | Alguien me debe, pero no hubo salida de dinero de mi parte. |
| Debo | Tengo una deuda, pero no entró dinero a mi bolsillo. |

Cada deuda tiene persona, título, descripción, monto, fecha, y opcionalmente **intereses** con:
- Tasa (con vista previa del total a pagar)
- Período: mensual, quincenal o anual
- Tipo: simple o compuesto
- Plazo en meses

Los abonos se registran y generan automáticamente el movimiento correspondiente (ingreso o egreso según el tipo de deuda).

---

### 4. Filtros
Búsqueda y exploración de todos los movimientos registrados con filtros combinables:

- **Por título**: búsqueda de texto en tiempo real.
- **Por monto mínimo**: muestra solo movimientos iguales o mayores al monto ingresado.
- **Por categoría**: filtra los movimientos de una categoría específica.
- **Por subcategoría**: refinamiento dentro de la categoría seleccionada.
- **Por tipo**: solo ingresos, solo egresos, o ambos.

Desde los resultados se puede editar o eliminar cualquier movimiento.

---

### 5. Categorías
Sistema de etiquetado jerárquico creado completamente por el usuario.

- Crea tantas **categorías** como necesites (Vivienda, Alimentación, Transporte, Salud, Ocio, etc.)
- Cada categoría puede tener múltiples **subcategorías** (Vivienda → Arriendo, Servicios, Internet)
- Las categorías se asignan al crear movimientos, gastos fijos y deudas
- Se muestran como badges de color en los registros para identificación rápida
- Persistentes en exportación/importación

---

### 6. Proyecciones
Simulaciones financieras para planear el futuro. Cada proyección se guarda, se puede abrir y cerrar individualmente, y crear tantas como se necesiten.

#### Simulador de Ahorro
Proyecta cuánto dinero habrás acumulado en X meses dado tu ingreso, gastos fijos, otros gastos y el porcentaje del sobrante que decides ahorrar. Opcionalmente incluye una tasa de rendimiento mensual (interés compuesto). Muestra la evolución mes a mes.

#### Calculadora de Deuda
Genera la **tabla de amortización completa** de un crédito. Soporta dos sistemas:
- **Sistema Francés** (cuota fija): estándar en Colombia para créditos de consumo e hipotecarios (Ley 546 de 1999).
- **Sistema Alemán** (capital fijo): cuota decreciente, menos común pero válido.

Muestra cuota inicial, total de intereses pagados, total pagado y el impacto de hacer pagos extras (cuántas cuotas se eliminan).

#### Meta Financiera
Defines una meta de ahorro (vacaciones, carro, fondo de emergencia) y la app calcula en qué mes y año la alcanzas según tu capacidad de ahorro actual. Muestra barra de progreso con el avance real.

#### Proyección Mensual
Simula tu balance mes a mes durante N meses si tus ingresos y gastos se mantienen constantes. Detecta y alerta si algún mes tu balance entraría en negativo.

#### Comparador de Escenarios
Compara dos situaciones financieras en paralelo durante el mismo período. Por ejemplo: "¿Qué pasa si aumento mis gastos fijos $300.000 vs si no los aumento?" Muestra qué escenario genera más ahorro y por cuánto.

---

### 7.  Consejos Financieros
Sección educativa con 10 consejos prácticos anclados al contexto colombiano:

- Fondo de emergencia (3–6 meses de gastos)
- Regla 50/30/20
- Peligros de las tarjetas de crédito y la tasa de usura
- CDT vs cuenta de ahorros y FOGAFIN
- Cómo usar Nequi/Daviplata para evitar el 4×1000
- Pensiones voluntarias y cuentas AFC (beneficio tributario)
- Riesgos del gota a gota
- Subsidios de vivienda VIS y el programa Mi Casa Ya
- Portabilidad financiera de crédito hipotecario
- Inflación y erosión del ahorro

---

## Novedades de la versión 2

### Guía de bienvenida
La primera vez que entras, la app explica los **3 pasos para hacerte responsable de tu dinero**: *Reconocer* (anotar a dónde va), *Mirar a futuro* (proyecciones y metas) y *Planificar* (organizar el mes). Insiste en ir paso a paso para crear el hábito sin cansarse por la novedad. Se puede releer desde el menú ☰ → "Guía de bienvenida". Quienes ya tenían datos no la ven automáticamente.

### Resumen
- El gráfico de gastos **arranca en el mes actual** (puedes elegir otro mes o "Todos").
- Si tienes metas de ahorro, el Resumen muestra **Ahorrado** y **Disponible**.
- En **Ver detalle** de ingresos aparece también el bloque **Ahorro**.

### Metas de ahorro (menú ☰)
- Crea varias metas pequeñas; cada una tiene **hitos automáticos** (10 %, 25 %, 50 %, 75 % y 100 %).
- Cada aporte recibe un agradecimiento sobrio y se muestra el avance.
- **Ahorrar no resta de tu balance**: es dinero que apartas. Disponible = Balance − Ahorrado.
- Al registrar un egreso puedes elegir **Cargar a → Ahorro: «meta»**. Si la meta aún no está completa, la app pregunta si estás seguro y el avance de la meta baja. Si borras ese egreso, el ahorro vuelve a la meta.

### Reportes financieros (menú ☰)
- Reporte **mensual** y **semestral** (calendario: ene–jun / jul–dic): ingresos, egresos, balance, dónde más gastaste (categorías), en qué gastaste más (títulos), mayor gasto, comparación con el período anterior y observaciones.
- **Descarga en PDF**.
- Cada mes nuevo, la app te recomienda ver el reporte con un banner destacado y un punto de aviso en el menú. En la app Android puedes activar además una **notificación el día 1 de cada mes**.
- Es un informe orientativo con tus datos; **no es un documento tributario**.

### Consejos con juego
La sección Consejos ahora tiene una **máquina de consejos**: 1 giro al día (sin dinero de por medio) que desbloquea un consejo nuevo. Hay una colección con los consejos descubiertos y los que faltan. Los consejos nuevos citan su fuente (ley, libro o artículo académico).

### Alertas de endeudamiento
Al registrar una deuda que tú debes pagar (*Me prestaron* / *Debo*) y al usar la Calculadora de Deuda, la app compara tus cuotas mensuales con tus ingresos y **avisa si superan el 30 %** (advertencia, no bloquea). Para las deudas del módulo Deudas, indica el *plazo estimado* para que se pueda calcular.

### Deudas: "Cargar a"
- Al registrar una deuda de tipo **Presté**, puedes elegir de qué ingreso (o de qué ahorro) sale el dinero. Así el **Detalle de Ingresos** siempre coincide con tu balance.
- En las deudas que tú pagas (**Debo** / **Me prestaron**), cada abono tiene el mismo selector "Cargar a".
- Si antes de esta mejora ya tenías préstamos o pagos que no se descontaron de tus ingresos, el Detalle de Ingresos muestra un aviso con el botón **Corregir ahora** (tu balance total no cambia).

### Filtros
- Botón **Borrar estos N** para eliminar todos los movimientos de los resultados, con **doble confirmación**.
- Al borrar un movimiento, los resultados se actualizan al instante.

---

## 🤖 Generar el APK (Android)
El proyecto incluye un flujo de GitHub Actions (`.github/workflows/build-apk.yml`) que construye el APK con Capacitor y lo adjunta al **release**:

1. Sube todos los archivos del proyecto al repositorio (incluidos `package.json`, `capacitor.config.json`, `scripts/`, `libs/` y los íconos `icon-192.png` / `icon-512.png`).
2. Cambia `appId` en `capacitor.config.json` por uno tuyo (ej. `com.tunombre.finanzas`).
3. En GitHub: **Releases → Draft a new release**, crea una etiqueta (ej. `v2.0`) y pulsa **Publish release**.
4. En la pestaña **Actions** verás "Construir APK". Al terminar (unos minutos), el APK aparece en los *Assets* del release.
5. Descárgalo en el celular e instálalo (permite "instalar apps de origen desconocido").

Sin configurar nada más, el APK se firma con la clave de depuración (se instala igual). Para un APK firmado con tu propia clave, agrega estos *Secrets* en el repositorio: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

> La app instalada como APK guarda sus datos aparte de la versión web. Para pasar tus datos: **Exportar** en la web e **Importar** en el APK.

---

## 📱 Instalación como PWA

La app puede instalarse en Android como si fuera una aplicación nativa:

**Android (Chrome):**
1. Abre la app en el navegador
2. Toca el menú ⋮ → "Añadir a pantalla de inicio"

Una vez instalada funciona sin conexión a internet.

---

## Datos y privacidad

- Todos los datos se guardan **exclusivamente en tu dispositivo** usando `localStorage`.
- Ningún dato se envía a servidores externos.
- Para hacer respaldo, usa el botón **Exportar** (genera un `.json`).
- Para restaurar o mover a otro dispositivo, usa **Importar**.
- El archivo exportado incluye: movimientos, fondos de ingreso, deudas, gastos fijos, quincenas/meses, categorías y proyecciones.

---

## Tecnologías usadas

| Tecnología | Uso |
|------------|-----|
| HTML5 | Estructura de la interfaz |
| CSS3 | Diseño visual, animaciones, tema oscuro |
| JavaScript (Vanilla) | Toda la lógica, sin frameworks |
| Chart.js (local) | Gráficas de gastos |
| jsPDF (local) | Reportes en PDF |
| Capacitor | Empaquetado como APK |
| localStorage | Persistencia de datos |
| Service Worker | Soporte offline (PWA) |
| Web App Manifest | Instalación como app nativa |

---

##  Cómo usar

1. Empieza registrando tus ingresos del período actual.
2. Registra cada gasto a medida que ocurre.
4. Crea categorías que reflejen tu estilo de vida.
5. Usa las proyecciones para planear metas concretas.
6. Exporta tus datos regularmente como respaldo.

---

##  Filosofía

> *"No se trata de ganar más, se trata de entender a dónde va lo que ya ganas."*

El mayor obstáculo para mejorar las finanzas personales no es la falta de ingresos — es la falta de conciencia. Esta app no juzga cuánto gastas ni en qué: solo te muestra la realidad de tus números para que seas tú quien tome decisiones informadas.

Registrar un gasto toma 10 segundos. Ese hábito, sostenido en el tiempo, puede cambiar completamente la relación que tienes con tu dinero.

---

*Desarrollado para uso personal. Sin publicidad, sin suscripciones, sin servidores.*

# MI GRAN LOGRO
se puede instalar haciendolo offline :D
