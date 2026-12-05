# Raccord

Juegos diarios de cine: **Rope** (unir dos actores por las películas que compartieron) y **Director** (adivinar quién dirigió una filmografía). Hecho con Next.js y React, con datos de TMDB.

## Cómo levantarlo

1. Instalá **Node.js 20 o más nuevo** (versión LTS) desde https://nodejs.org si todavía no lo tenés. Para chequear: `node -v` en una terminal.
2. Abrí una terminal en esta carpeta (en el Explorador de Windows: clic derecho sobre la carpeta → "Abrir en Terminal").
3. Instalá las dependencias (solo la primera vez):
   ```
   npm install
   ```
4. Levantá la app:
   ```
   npm run dev
   ```
5. Abrí http://localhost:3000 en el navegador.

Arranca con un **catálogo de muestra** (unas 130 películas cargadas a mano, sin fotos), así que funciona antes de tener la key de TMDB.

## Cargar los datos reales de TMDB

1. Creá una cuenta en https://www.themoviedb.org y pedí acceso a la API en **Settings → API** (gratis para uso no comercial).
2. Copiá el archivo `.env.example`, renombrá la copia a `.env.local` y pegá el **API Read Access Token** (el texto largo que empieza con `eyJ`) después de `TMDB_READ_TOKEN=`.
3. Corré:
   ```
   npm run data
   ```
   Descarga unas 1.500 películas (las más votadas y las mejor puntuadas) con su reparto y director. Tarda unos minutos y escribe `data/catalog.json`.
4. Reiniciá `npm run dev`. Ya vas a ver caras y pósteres reales.

Para traer más o menos películas, ajustá `TMDB_PAGES_POPULAR` y `TMDB_PAGES_TOP_RATED` en `.env.local` (20 películas por página).

## Estructura

```
app/            layout, página y estilos globales
components/     interfaz: App (navegación), Rope, Director, Pages (inicio, stats, ayuda), Result, ui
lib/catalog.ts  carga el catálogo y arma los índices (grafo de actores, filmografías, búsqueda)
lib/game.ts     reglas de los dos juegos, puntajes y desafío diario (funciones puras, sin interfaz)
lib/storage.ts  estadísticas y rachas, guardadas en el navegador
data/           catalog.json (muestra o TMDB)
scripts/        fetch-tmdb.mjs, la descarga de datos
public/covers/  carátulas de los juegos
```

## Pendientes conocidos

- **Carátula de Rope:** `public/covers/rope.jpg` es una foto de estudio antigua usada como referencia visual. Antes de lanzar hay que reemplazarla por una con derechos claros.
- **Licencia de TMDB:** el uso gratis es solo no comercial. Antes de poner publicidad o cobrar, hay que firmar un acuerdo comercial con TMDB.
- **Estadísticas:** viven en el navegador de cada persona. Para que se guarden entre dispositivos hacen falta cuentas y una base de datos.
- **Desafío diario:** se calcula en el navegador a partir de la fecha. Es igual para todos mientras usen el mismo catálogo; con un servidor se podría fijar y programar.
- **Búsqueda:** solo encuentra películas que están en el catálogo descargado.

## Publicar en Vercel

Subí la carpeta a un repo de GitHub e importalo en https://vercel.com. No necesita variables de entorno, porque los datos ya quedan en `data/catalog.json`.

---
This product uses the TMDB API but is not endorsed or certified by TMDB.
