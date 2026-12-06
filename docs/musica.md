# Música de bienvenida de IMPACTO RP

La bienvenida ofrece «Entrar con música» y «Entrar sin música». La elección se conserva durante la sesión de la pestaña y la canción continúa al cambiar de página. Tras recargar, nunca se inicia sonido automáticamente: se puede reactivar con el botón de reproducción. Cerrar la bienvenida equivale a entrar sin música.

## Cambiar la canción desde el chat (recomendado)

1. Consigue el archivo MP3 de la canción que tengas permiso para utilizar.
2. Adjunta el archivo en este chat. También puedes compartir un enlace público directo al MP3; un enlace a una página de Spotify o YouTube no es un archivo de audio.
3. Escribe: «Cambia la música de bienvenida por este audio». Se subirá el archivo al alojamiento de medios y se actualizará la canción, sin cambiar el resto de la web.
4. Prueba la opción «Entrar con música». Si ya cerraste la bienvenida, pulsa el botón de reproducción en la esquina inferior izquierda.
5. Publica la actualización para que los visitantes escuchen la nueva canción.

## Configuración para quien edite el código

1. Sube el audio mediante `lovable-assets` y guarda el puntero `.asset.json` en `src/assets/` (no guardes el MP3 binario en el repositorio).
2. En `src/lib/audio-config.ts`, importa ese puntero y asigna su propiedad `.url` a `MUSIC_URL`. Alternativamente, usa un enlace HTTPS directo y público al audio.
3. Ajusta `MUSIC_INITIAL_VOLUME` si lo necesitas: `0.25` equivale al 25%.
4. Publica y verifica reproducción, pausa y volumen en ordenador y teléfono.

La canción está pendiente de recibir. Mientras `MUSIC_URL` esté vacío, la web entra en silencio y avisa al intentar reproducir; no solicita archivos inexistentes.