# Pokémon Speed

## Juega en línea

[**Abrir Pokémon Speed en GitHub Pages**](https://carlesvall.github.io/PokemonSpeed/)

Herramienta web no oficial para entrenar y consultar la **Velocidad Base** de los Pokémon permitidos en **Pokémon Champions · Reglamento M-D**. Está pensada para practicar decisiones de velocidad y preparar combates dobles desde el navegador, sin cuenta ni servidor.

## Funciones

- **Comparar:** responde si el Pokémon retador es más rápido, igual o más lento que el de referencia. La partida encadena rondas y guarda la mejor racha en el navegador.
- **Adivinar velocidad:** escribe la Velocidad Base exacta del Pokémon mostrado. Si fallas, se revela el valor y recibes una pista de si era mayor o menor.
- **Tabla de velocidades:** consulta el catálogo completo, busca por nombre o forma, filtra por uno o dos tipos y por rangos de Velocidad Base, y cambia el orden de la tabla.
- **Simulación de combate doble:** crea equipos de hasta seis Pokémon por lado, elige dos combatientes y visualiza el orden de movimiento. Permite ajustar puntos de velocidad, naturaleza, etapas de Velocidad, Viento Afín, Espacio Raro, clima y las habilidades meteorológicas compatibles disponibles en la interfaz.
- **Formas y megaevoluciones:** las formas regionales, multiformas, variantes de habilidad y megaevoluciones se muestran como entradas independientes. La tabla las identifica con etiquetas diferentes y permite filtrarlas. En el simulador se puede cambiar entre todas las formas de una misma especie.

## Catálogo y fuentes

El catálogo activo es una instantánea del **6 de diciembre de 2026** del Reglamento M-D. Contiene **349 entradas**: 265 Pokémon o formas y 84 entradas de megaevolución. Las tres formas de Tatsugiri y las tres de Mega-Tatsugiri cuentan por separado; Greninja con Fuerte Afecto también tiene una entrada propia. Durante el juego no se consulta ninguna API.

- Elegibilidad: [Reglamento M-D de WikiDex](https://www.wikidex.net/wiki/Reglamento_M-D), contrastado con el [anuncio oficial de Pokémon Champions](https://news.pokemon-home.com/en/page/878.html).
- Velocidades: fichas individuales de [WikiDex](https://www.wikidex.net/) para las incorporaciones y [catálogo M-B](src/data/pokemon-mb.json) verificado para las entradas anteriores.
- Ilustraciones y páginas de cada Pokémon: [WikiDex](https://www.wikidex.net/). Las imágenes se enlazan desde su CDN; no se distribuyen en este repositorio.

> La simulación es una ayuda visual para comparar velocidades. No pretende sustituir un calculador de daño ni cubrir todas las reglas, habilidades, objetos o redondeos del juego.

## Desarrollo local

Requiere Node.js 22 o una versión compatible con las dependencias del proyecto.

```bash
npm install
npm run dev
```

Vite mostrará la URL local de desarrollo en la terminal.

### Comandos

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo. |
| `npm run test` | Ejecuta las pruebas de la lógica de juego con Vitest. |
| `npm run test:watch` | Ejecuta las pruebas en modo interactivo. |
| `npm run validate:data` | Valida estructura, IDs, tipos, velocidades y recuento del catálogo M-D activo. |
| `npm run audit:mega-speeds` | Contrasta las velocidades de las megaevoluciones del catálogo M-B con PokéBase. |
| `npm run build` | Comprueba TypeScript y genera la versión de producción en `dist/`. |
| `npm run generate:data` | Regenera el catálogo M-D desde WikiDex, conservando las velocidades verificadas del catálogo M-B. |

Antes de publicar cambios en los datos, ejecuta:

```bash
npm run validate:data
npm run test
npm run build
```

## Despliegue

El proyecto se publica automáticamente en GitHub Pages al hacer *push* a la rama `main`. El flujo de trabajo [deploy-pages.yml](.github/workflows/deploy-pages.yml) instala las dependencias con `npm ci`, crea `dist/` mediante `npm run build` y lo despliega en Pages.

La configuración de Vite toma el nombre del repositorio desde `GITHUB_REPOSITORY`, por lo que genera correctamente las rutas bajo `/PokemonSpeed/` al desplegarse en Pages.

## Estructura

```text
src/
├── components/       Interfaz de juego, tabla, tarjetas y simulador
├── data/             Catálogos M-B y M-D locales y tipos TypeScript
├── domain/           Lógica pura de rondas y validación del catálogo
├── hooks/            Estado de los modos de entrenamiento
└── styles.css         Estilos globales y diseño adaptable
scripts/              Generación, corrección y validación de datos
.github/workflows/    Despliegue automático en GitHub Pages
```

## Tecnologías

React, TypeScript, Vite y Vitest. La aplicación es estática: no usa backend, cuentas, analítica ni cookies. La mejor racha de cada modo se conserva únicamente en `localStorage` del navegador.

## Aviso

Pokémon y Pokémon Champions son marcas de sus respectivos titulares. Esta es una herramienta de entrenamiento creada por la comunidad y no está afiliada ni respaldada oficialmente por The Pokémon Company.

### Actualizar un reglamento

El generador consulta la API de WikiDex como lista operativa de Pokémon
permitidos, formas y megaevoluciones. Cada reglamento configurado enlaza además
el anuncio oficial de Pokémon Champions como contraste de procedencia. Ejecuta
primero el modo informe y revisa altas, bajas y cambios; después repite con
`--write`. La aplicación no consulta ninguna API durante una partida.

```bash
npm run update:regulation -- --code M-D
npm run update:regulation -- --code M-D --write
```

Para M-D, la fuente del listado es [Reglamento M-D de WikiDex](https://www.wikidex.net/wiki/Reglamento_M-D), contrastada con el [anuncio oficial](https://news.pokemon-home.com/en/page/878.html). El catálogo M-B permanece versionado como base de velocidades y control de bajas.

El informe falla (código de salida distinto de cero) si el catálogo no cumple
los mínimos configurados, pierde entradas conocidas o no alcanza el número de
especies nuevas. Las formas se cuentan una sola vez por número de Pokédex.
Las bajas legítimas deben contrastarse y declararse explícitamente mediante
`allowedRemovals` en `scripts/regulation-config.ts`; no hay una opción de CLI
para saltarse estas comprobaciones. Una sección de velocidad ausente o ambigua
requiere corregir el parser o añadir una excepción contrastada, nunca usar la
velocidad de otra forma.

`--write` aplica las mismas comprobaciones y reemplaza el archivo de forma
atómica. Para validar un catálogo generado, indica su ruta:

```bash
npm run validate:data -- src/data/pokemon-md.json
```

Sin ruta se valida M-D. La aplicación carga `src/data/pokemon-md.json`.
