# Running Start

Prueba web real para Android: pasos estimados mediante acelerómetro y distancia mediante GPS. No incluye simulaciones.

Abre la URL HTTPS en Chrome de Android, inicia y autoriza los permisos. Camina 20 pasos con el teléfono en el bolsillo y compara el resultado. Mantén la página visible y la pantalla encendida.

## Alcance

- `devicemotion` detecta impactos: es experimental, puede contar sacudidas y no accede al podómetro nativo de Android.
- `geolocation.watchPosition` registra distancia GPS con filtros de precisión y saltos; puede tener errores.
- Captura pausada al ocultar la página. No garantiza seguimiento en segundo plano.
- Última sesión guardada solo en localStorage del celular, incluidas coordenadas. Descarga JSON y borrado disponibles.
- No envía datos a un servidor ni sincroniza a los 10 participantes. Esa fase requiere API y aplicación Android para segundo plano.

## Desarrollo

Sitio estático sin dependencias. Servir con `python3 -m http.server 8000` para inspección local; usar HTTPS al probar sensores en otro dispositivo.

GitHub Pages: rama main, carpeta raíz. El plan debe permitir Pages en repositorios privados. No cambiar automáticamente la visibilidad.

La validación con señales artificiales comprueba lógica, no precisión física. Calibrar en Android real.
