# Simulador UT — palpadores, defectos y calibración

Simulador didáctico de ensayos por ultrasonidos (impulso-eco, contacto) basado en el
**Tema 4.8.5 END Ultrasonidos** del curso IWE (CESOL).

## Cómo abrirlo

Doble clic en `index.html` (Chrome o Edge). No necesita instalación, internet ni servidor.
El escenario se guarda solo en el navegador; con **Guardar escenario** se descarga un `.json`
que se puede recuperar con **Cargar** (útil para preparar ejercicios).

El manual de usuario con capturas está en `Manual_Simulador_UT.pdf`.

## Qué hace

| Parte | Contenido |
|---|---|
| Probetas | Chapa plana, soldadura a tope en V (sobreespesor, penetración, biseles), bloque V1 (R100, Ø50 con escala de ángulos, Ø1,5) y bloque DAC (taladros a T/4, T/2, 3T/4) |
| Palpadores | Normal 0° (4 MHz Ø10, 2 MHz Ø24), TR 5 MHz, angulares 35°/45°/60°/70° (4 MHz 8×9), 45°/60° 2 MHz 20×22 y 45° de ondas longitudinales |
| Defectos | Poro, porosidad agrupada, taladro lateral, escoria, grieta, falta de fusión en bisel (se alinea sola con el bisel), falta de penetración, laminación |
| Equipo | Ganancia, rango, retardo, velocidad, cero, ángulo, valor X, espesor, rectificación, rechazo, memoria de picos, congelar, puertas A/B arrastrables |
| Lecturas | Amplitud, SA (recorrido), PA (proyección), RA (desde el frente), DA (profundidad con corrección de saltos y nº de pierna), dB frente a DAC |
| Calibración | 1) Base de tiempos con palpador normal en V1 · 2) Punto de salida en R100 · 3) Base de tiempos angular (ecos 100/200) · 4) Ángulo real con Ø50 · 5) Curva DAC con niveles y corrección de transferencia |
| Ecodinámica | Curva altura del eco (puerta A) – posición del palpador, por registro manual o barrido automático; dimensionamiento por caída de 6 / 12 / 20 dB con bordes situados en la probeta (apartado 5.2 del tema) |
| Visualización | Haz (eje y bordes a −6 dB) con saltos, animación del frente de onda y de las ondas devueltas por cada reflector, cursor sincronizado en la pantalla A, cruz roja con la posición del eco según la calibración del equipo |

Cada palpador "usado" tiene desviaciones ocultas (ángulo real, punto de salida, retardo de la zapata)
que solo se descubren calibrando. El **modo instructor** muestra los valores reales para corregir.

## Física implementada (resumen)

- Ley de Snell en la zapata: el ángulo nominal es para acero; en aluminio o inoxidable cambia.
- Campo próximo N = D²/4λ, divergencia sen γ₀ = 1,22 λ/D y γ₋₆dB = 0,51 λ/D.
- Ley de la distancia (fondo ≈ 1/s, taladro ≈ s^-1,5, poro ≈ 1/s²), atenuación y ruido de grano.
- Reflectores planos: eco especular según la orientación respecto al haz + difracción en las puntas.
- Efecto esquina con pérdidas por conversión de modo (fuerte con 45°, débil con 70°).
- Sombra de los defectos sobre el eco de fondo, ecos múltiples, césped en los rebotes.

**Es un modelo didáctico** (haz con perfil gaussiano sobre su eje, no un cálculo por elementos finitos):
reproduce las tendencias del tema pero los dB absolutos no corresponden a un equipo concreto.

### Supuestos a revisar
- Geometría del bloque V1 **simplificada**: se mantienen R100 con ranura central, altura 100 mm,
  Ø50 y Ø1,5, pero las posiciones exactas de los taladros deben contrastarse con EN ISO 2400.
- Velocidades, atenuaciones y ruido de los materiales son valores típicos de bibliografía.
- Dimensiones de palpadores (cristal, zapata, valor X) son típicas de catálogo, no de un fabricante concreto.

## Cómo ampliarlo

Todo se basa en **registros**: se añade un fichero, se pone su `<script>` en `index.html` y aparece
solo en la interfaz.

| Para añadir… | Fichero de ejemplo | Qué registrar |
|---|---|---|
| Material | `js/datos/materiales.js` | `UT.registros.materiales.registrar({id, nombre, cL, cT, atenL, atenT, ruido})` |
| Palpador | `js/datos/palpadores.js` | `UT.registros.palpadores.registrar({id, nombre, tipo, onda, angulo, frecuencia, cristal, zapata, indice, cuerpo})` |
| Probeta | `js/probetas/chapa.js` | `{id, nombre, parametros, construir(p)}` → polígono, superficies de exploración, espesor |
| Defecto | `js/defectos/planos.js` | `{id, nombre, parametros, crear, primitivas, dibujar, distancia}`; el panel de edición se genera solo a partir de `parametros` |
| Calibración | `js/calibracion/procedimientos.js` | `{id, titulo, orden, pasos, preparar(), crear(cont)}` |
| Pestaña | `js/ui/pestanas.js` | `UT.registros.pestanas.registrar({id, titulo, orden, crear(cont)})` |

Los defectos se describen con reflectores elementales que entiende el motor
(`punto`, `cilindro`, `elipse`, `plano`, `vertice`), así que un tipo nuevo normalmente
no requiere tocar la física.

### Estructura

```
index.html            página y orden de carga
css/estilos.css
js/nucleo/ut.js       registros, eventos, utilidades, geometría 2D
js/datos/             materiales y palpadores
js/probetas/          chapa, soldadura en V, bloques V1 y DAC
js/defectos/          volumétricos y planos
js/fisica/            palpador real (Snell, N, divergencia), motor de ecos, señal A-scan
js/vistas/            vista de la probeta (haz, ondas, interacción) y pantalla A
js/ui/                controles, mandos del equipo, pestañas
js/calibracion/       procedimientos de calibración
js/ecodinamica/       curva ecodinámica y dimensionamiento por caída de dB
js/app.js, main.js    estado, guardado y arranque
```

### Ideas para siguientes versiones
- Representación B (barrido).
- Método DGS con diagrama general.
- TOFD (dos palpadores), técnica tándem y uniones en T.
- Bloque V2 (R25/R50) y modo examen con defectos ocultos.

## Controles rápidos

- Arrastrar palpador / defectos con el ratón; rueda = zoom; arrastrar fondo = desplazar; doble clic = encuadrar.
- ← → mueven el palpador 0,5 mm (Mayús 5 mm, Alt 0,1 mm); **D** lo gira; **+ / −** ganancia; **Supr** borra el defecto seleccionado; **Esc** cancela la colocación.
