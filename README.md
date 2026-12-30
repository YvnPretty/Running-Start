# Running Start

## Prueba rápida

Abre la portada y elige **Probar 100 m sin GPS**. La vuelta de 15 segundos es una simulación local. Puedes pausarla, reanudarla o repetirla. No pide ubicación, guarda marcas ni entra en las salas.

Para correr de verdad, abre el sitio por HTTPS en tu celular. Ingresa un alias, elige una meta y pulsa **Correr solo** o **Crear sala**. También puedes unirte a otra sala con su propia meta. Pulsa **Iniciar carrera**, permite la ubicación precisa y espera la cuenta regresiva.

- El ritmo medio se calcula a partir de 10 m con el tiempo activo. Al alcanzar la meta puedes continuar hasta pulsar **Finalizar**.
- Mantén la pantalla encendida y la página visible. El registro se pausa en segundo plano.
- El recorrido queda en este navegador. Al activar las calles, OpenStreetMap recibe solicitudes de imágenes de la zona. Las salas sincronizan el alias, el estado, la distancia y el tiempo, sin coordenadas.
- Los pasos se estiman por distancia y longitud del paso. La prueba experimental de acelerómetro está en `sensores.html`.

## Desarrollo

Sitio estático sin dependencias. Servir con `python3 -m http.server 8000` para inspección local; usar HTTPS al probar sensores en otro dispositivo.

GitHub Pages: rama main, carpeta raíz. El plan debe permitir Pages en repositorios privados. No cambiar automáticamente la visibilidad.

La validación con señales artificiales comprueba lógica, no precisión física. Calibrar en Android real.

## Corrección de sensores v1.1

- Lectura con gravedad y alternativa sin gravedad cuando la primera no está disponible.
- Intento alternativo con Generic Sensor API si no llegan eventos y el navegador lo permite; no omite permisos.
- Detector con filtro ajustado al tiempo entre lecturas, histéresis y umbral configurable.
- Contador visible de lecturas y señal, aviso de ausencia de datos y botón para reactivar permisos.
- Abre el enlace directamente en Chrome, no dentro del navegador de otra aplicación. Si no hay lecturas, revisa el permiso Sensores de movimiento del sitio.

Ejecutar `node --test tests/sensors.cjs`. Estas pruebas usan entradas artificiales para verificar la lógica; no validan precisión física en un teléfono.

## iOS y Android v1.2

El permiso de movimiento se solicita desde un botón dedicado, directamente al tocarlo, antes de esperas o diálogos. Esto conserva la activación del usuario exigida por Safari. El permiso de ubicación es independiente. Los mensajes de recuperación se adaptan a iPhone/iPad y Android.

La web no lee Apple Salud, Health Connect ni sus contadores de pasos. El conteo sigue siendo una estimación con el acelerómetro mientras la página está visible. Las pruebas de permisos son automatizadas; se requiere comprobar ambos dispositivos físicamente.


## Refinamiento v1.3

- El acelerómetro necesita detectar una secuencia de tres impactos plausibles antes de sumar; se acreditan los tres juntos. No es un podómetro nativo y la precisión física sigue pendiente de calibración.
- El GPS descarta señal por encima de ±25 m, datos viejos y saltos incompatibles con una caminata. No une tramos separados por una pausa o falta de señal. Los recorridos muy cortos pueden quedar debajo del margen de error.
- El modo Solo GPS funciona sin permiso de movimiento y deja los pasos sin estimación.
- Para una prueba útil: espera GPS listo al aire libre, camina 20 pasos manualmente contados para revisar el acelerómetro y usa un tramo de 50–100 m para revisar distancia GPS.

## Mapa y resumen v2

La portada muestra una ruta GPS y un cronómetro de tiempo activo. Los pasos se estiman al terminar: distancia GPS ÷ largo de un paso (70 cm ajustables), no mediante podómetro. Las pausas y el tiempo con la página oculta no se incluyen. Mantén la pantalla encendida mientras caminas. La app conserva solo la última caminata en el navegador, con exportación JSON y borrado.

Las calles se muestran con Leaflet y teselas de OpenStreetMap. El control Mostrar calles evita solicitar imágenes de la zona a OpenStreetMap sin interrumpir la captura de GPS. El modo anterior permanece disponible en sensores.html.

Pruebas: `node --test tests/*.cjs`.

### v2.1
El mapa muestra la primera posición disponible como un punto con círculo de precisión, aunque todavía no sea apta para sumar distancia. Si la señal es moderada se aceptan tramos solo cuando el avance supera el margen de error y se anuncian como aproximados. Si no hubo avance medible el resultado se muestra sin distancia ni pasos, no como un cero confirmado.

### v2.2
El trazo punteado y la distancia usan filtros distintos. La línea punteada refleja posiciones aproximadas sin convertirlas automáticamente en metros o pasos. Si el seguimiento queda quieto tras la primera posición, se solicita una lectura fresca, sin continuar en segundo plano.

### v2.3
Para caminatas cortas, tres avances consecutivos y coherentes pueden estimar un tramo que aún está por debajo del umbral principal. Se marca como aproximado en el resumen y en `coarse`; un punto aislado o el vaivén del GPS no confirman distancia.

### Vista completa v2.5
Al iniciar, el mapa usa todo el espacio disponible del navegador, con cronómetro y controles a la vista. Reducir y Ampliar alternan el diseño sin detener el GPS. Finalizar vuelve al resumen. Safari puede mantener visible su propia barra.

## Carreras compartidas v3
La entrada usa un alias local, no una cuenta ni una contraseña. La lista muestra las carreras disponibles y permite incorporarse después de la salida; cada participante usa su propio cronómetro. **Correr solo** no requiere el servidor. El modo compartido publica únicamente el alias, el estado, la distancia y el tiempo; la ruta permanece en el dispositivo. Los resultados se basan en GPS estimado y no están certificados.

Frontend: GitHub Pages. API: servicio gratuito Render con rutas descritas en `race-server/README.md`. Las salas son temporales y se pierden si el servicio duerme o reinicia. El primer acceso puede tardar en despertar el servidor.

### v3.2: alias único por carrera
La sala rechaza el mismo alias aunque cambien las mayúsculas. El mismo navegador conserva su participación para que reabrir la página no agregue otro corredor. El alias no es una cuenta global ni prueba identidad entre dispositivos.
