# API de salas de Running Start

`npm start` · Node.js 22+ · sin dependencias. Usa `PORT` (por defecto 8787) y `GET /healthz` para comprobar salud. Pruebas: `npm test`.

Cada sala admite hasta 24 participantes y caduca después de 12 horas sin actividad. El servicio mantiene las salas en memoria; un reinicio, redeploy o suspensión del proceso las borra. No es una cuenta permanente ni un historial de competición. Se reciben alias y métricas declaradas por cada navegador; no se reciben ni devuelven coordenadas. El token es individual y no forma parte del estado compartido de la sala.

Por defecto permite el origen de GitHub Pages previsto. Los orígenes de localhost se permiten solo fuera de producción. `ALLOWED_ORIGINS` acepta orígenes HTTPS adicionales separados por comas.

La lista pública `GET /rooms` permite unirse sin escribir un código y solo muestra código, meta, cupo usado y estado de la sala. No muestra alias ni actividad individual.
