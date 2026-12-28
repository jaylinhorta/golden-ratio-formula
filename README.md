# Terna

Un color entra, tres salen: **Main**, **Second** y **Accent**.

Este repositorio guarda el motor de color, sus pruebas y la marca. La herramienta con interfaz vive en el sitio de Jaylin Horta, en `/terna`, dentro del Resources Hub.

## Usar el motor

Sin dependencias.

```js
import { buildPalette, contrast, textOn } from './src/terna.js';

const p = buildPalette('#1F4D3A', { formula: 'golden', mood: 'balanced', target: 3 });
// { main: '#1F4D3A', second: '#DFDAEA', accent: '#CC8900' }

contrast(p.main, p.accent); // 3.28
textOn(p.accent);           // '#181005'
```

| Opción | Valores |
|---|---|
| `formula` | `golden` (137.5°), `complementary`, `split`, `triadic`, `analogous`, `mono` |
| `mood` | `soft`, `balanced`, `vivid` |
| `target` | Contraste mínimo de Accent sobre Main: `3` (botones, íconos) o `4.5` (texto) |

## Qué garantiza

- Main nunca cambia.
- Accent sobre Main siempre llega al contraste pedido (WCAG 2.2).
- `textOn()` siempre da 4.5:1 o más.
- Los tres colores se distinguen entre sí.

Las pruebas lo comprueban en 4,500 combinaciones:

```bash
npm test
```

## Normas que sigue

| Norma del W3C | Qué usa Terna |
|---|---|
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) (Recomendación) | Fórmula de contraste y metas: 4.5:1 para texto (1.4.3), 3:1 para texto grande, íconos y controles (1.4.3 y 1.4.11). Se compara sin redondear: 4.499 no llega a 4.5. |
| [CSS Color 4](https://www.w3.org/TR/css-color-4/) (borrador de Candidate Recommendation) | Conversión a OKLCH, tono sin efecto en grises, diferencia de color (ΔEOK) y ajuste a los colores que la pantalla puede mostrar (sección 14.2.2). |

La proporción áurea y las armonías no son normas del W3C: son criterio de diseño.

## Qué no garantiza

Que la paleta sea bella. No hay consenso científico en que la proporción áurea se vea mejor que otras; es un buen punto de partida. Second y Accent pueden tener poco contraste entre sí: la herramienta lo muestra y avisa cuándo un par no sirve para texto.

## Cambiar el motor

El sitio usa una copia en `src/lib/terna.js`. Cambia primero este repositorio, corre las pruebas y luego copia el archivo.
