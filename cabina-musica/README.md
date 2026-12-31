# Cabina

App web instalable (Android, iPhone y compu) para **crear, mezclar y escuchar música**.

| Pestaña | Qué hace |
|---|---|
| **Crear** | Compone una canción completa (batería, bajo, acordes y melodía) en 9 ritmos: norteño, cumbia, reggaetón, corrido tumbado, balada, rock, lo-fi, house y trap. Todo se edita en la cuadrícula. |
| **Escenario** | Siete instrumentos animados que se mueven con las notas que suenan: pistones con la digitación de una trompeta, trastes, teclas, fuelle. También se tocan y se graba lo que tocas. |
| **Mezclar** | Mesa por instrumento (volumen, lado, ecualizador, reverberación, eco) y dos tornamesas con cruce, igualar tempo, repetición y filtro. Graba la mezcla. |
| **Escuchar** | Reproductor de Spotify con tu cuenta (Premium): recientes, guardadas, listas y búsqueda. |
| **Canciones** | Tus canciones guardadas, exportar a WAV y tus audios. Con cuenta, se sincronizan. |

Sin cuenta y sin internet funciona todo menos Spotify y la sincronización.

## Spotify

Cada quien registra su propia app en <https://developer.spotify.com/dashboard>; la pestaña **Escuchar** trae los pasos y la dirección exacta que hay que pegar en *Redirect URIs*. La entrada usa PKCE: no hay secreto ni contraseña en la app.

Las [reglas de Spotify](https://developer.spotify.com/policy) no permiten mezclar su música con otro audio ni sincronizarla con animaciones. Por eso Spotify es sólo reproductor, y la Cabina se calla cuando suena Spotify (y al revés). En las tornamesas se usan tus canciones y audios propios.

## Base de datos

Comparte el proyecto de Supabase con Gastos (misma cuenta y contraseña), pero todo lo suyo está aparte:

- Tablas en el esquema `musica` (`projects`, `settings`), con seguridad por fila: cada quien ve sólo lo suyo.
- La app entra por las funciones `public.musica_*`. Así no hubo que cambiar los *Exposed schemas* que usan las demás apps.
- La sesión se guarda con nombre propio (`cabina-auth`): salir aquí no cierra Gastos.

El esquema está en `supabase/migrations/` y ya está aplicado.

## Desarrollo

```bash
npm install
npm run dev      # http://127.0.0.1:5173/cabina-musica/
npm test
npm run build
```

```
src/music/     modelo de la canción, teoría y generador
src/audio/     instrumentos sintetizados, mezcla, secuenciador, tornamesas, tempo, WAV
src/stage/     dibujos animados de los instrumentos
src/spotify/   entrada, datos y reproductor
src/cloud/     cuenta y sincronización
src/views/     una pantalla por pestaña
```
