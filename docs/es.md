# Irigo Angers

## Presentación

Esta integración trae la **red Irigo** a Gladys: las tres líneas de tranvía (A, B y C) y los autobuses de Angers Loire Métropole. Da las **próximas salidas, corregidas en tiempo real, con su retraso**, en las paradas que elijas (tres en el formulario, hasta 10 más con un botón), filtradas por línea y dirección. También sigue el **tráfico** de hasta seis líneas (normal, aviso de tráfico, alterado, muy alterado) según las alertas de Irigo: desvíos, estaciones sin servicio, obras, manifestaciones. Cada parada y cada línea se convierte en un dispositivo para mostrar en un panel y usar en escenas.

Los datos proceden de los **datos abiertos oficiales de la red Irigo**, publicados en `transport.data.gouv.fr` bajo la Licence Ouverte 2.0 (Etalab): sin cuenta ni clave. El **horario** (GTFS) se descarga una vez al día si cambió, y la integración lo guarda. El **tiempo real** (GTFS-RT) de toda la red se lee en **una sola petición para todas las paradas seguidas**, cada minuto por defecto (cada 10 minutos mientras ninguna parada anuncie nada en la próxima media hora, de noche). Las alertas se leen cada 5 minutos.

Irigo envía sus **estimaciones para la próxima hora**: una salida de la próxima hora tiene su hora estimada y su retraso. Más allá es el **horario teórico**, marcado «(teórico)». Se avisa de los **viajes suprimidos** y de las **paradas sin servicio** (desvíos); un tranvía o un autobús que ya ha pasado deja de anunciarse, aunque fuera adelantado.

Es una integración **en la nube**: contacta con `www.data.gouv.fr` y `chouette.enroute.mobi` (horario), `ara-api.enroute.mobi` (tiempo real, el servidor que publica el de Irigo) y `notify.ratpdev.com` (alertas, el servidor de RATP Dev, cuya filial RD Angers explota la red). Nada más sale de tu red.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Nada más: los datos abiertos de Irigo no piden cuenta ni clave.

## Configuración

| Campo                   | Qué escribir                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Parada 1, 2, 3          | El nombre de la parada tal como aparece en ella («Foch-Haras», «Gares Papin») o el identificador de un andén («1HARA»). |
| Línea                   | Solo esta línea: «A», «tram B», «1» o «E20». Vacío: todas las líneas de la parada.                                      |
| Dirección               | Solo los destinos que contienen estas palabras: «Roseraie», «Avrillé \| Verneau». Vacío: los dos sentidos.              |
| Líneas seguidas         | Las líneas cuyo tráfico sigues, seis como máximo: «A, B, C, 1».                                                         |
| Lectura del tiempo real | Cada 30 segundos, cada minuto, cada 2 minutos o cada 5 minutos.                                                         |
| Idioma de los textos    | Nombres de los dispositivos, resúmenes y salidas de las escenas. Los nombres de paradas y los avisos quedan en francés. |

Una parada reúne los andenes de un mismo nombre en un mismo lugar: «Foch-Haras» da los dos sentidos de los tranvías y autobuses que pasan por allí. Si el mismo nombre existe en dos lugares («Chevallerie», «Petite Lande»), forma dos paradas: escribe entonces el identificador de uno de sus andenes. El botón **Buscar una parada** da las paradas que contienen unas palabras, con los identificadores de sus andenes y sus líneas («Foch-Haras [1HARA, 2HARA, HARAS, HARAS-E] → A, C, 1, 2, 3, 4, 6, 8, 9, 10, 11, 301»). Bastan unas palabras cuando una sola parada las contiene. Las estaciones de tranvía tienen sus propios andenes («1HARA», «2HARA»). **Probar la conexión** vuelve a pedir el horario y lee al momento cada parada y cada línea.

Una línea se escribe como en el vehículo: «A», «B», «C» («tram A» también vale), «1» (o «01»), «E20» (o «20»), «N1», «NavM»… Las líneas escolares («101»…) se mantienen, como las líneas 301 y 302, reservadas a los usuarios de los ESAT y MFR.

Más paradas que las tres del formulario (casa, trabajo, colegio…): **Añadir una parada** toma los mismos tres campos — parada, línea, dirección — y sigue hasta 10 paradas más. **Listar las paradas** muestra todas las paradas seguidas, numeradas; **Quitar una parada** toma ese número (o el nombre). Las paradas añadidas se guardan en la configuración de Gladys y siguen así sus copias de seguridad.

## Uso

### Dispositivos

En la pestaña **Descubrir**, crea los dispositivos que quieras:

- **Irigo \<parada\>**: la próxima salida en texto («A → Roseraie · 3 min (+2 min de retraso)»), la espera de la próxima salida y de la siguiente (minutos) y el retraso de la próxima (minutos, publicado solo si se sigue en tiempo real);
- **Irigo tranvía A**, **Irigo línea 8**, **Irigo línea E20**…: el tráfico en texto («Tráfico alterado: Ligne 8 déviée du 09/11 au 18/12 à Beaucouzé») y el número de avisos de tráfico en curso.

De noche, sin salida en las tres horas siguientes, el dispositivo muestra la primera salida de la mañana.

### Tráfico

Irigo publica **alertas**: un título, un texto, las líneas afectadas, sus periodos y a menudo el plano del desvío (un PDF en irigo.fr). Los emojis de los títulos se quitan; los del texto se quedan (⚠ la causa, ⛔ las paradas sin servicio, ▶ la indicación). El estado de una línea viene de su alerta más grave en curso: **muy alterado** para una interrupción o un cierre, **alterado** para un desvío, estaciones sin servicio, una manifestación o retrasos, **aviso de tráfico** si no (horarios de fiestas, línea reservada); **normal** sin alerta. Una alerta que empieza en los tres días siguientes se muestra como «próxima». Los periodos son los que publica Irigo: un desvío «du 09/11 au 18/12» cuenta durante todo su periodo.

### Widgets del panel

![El widget de salidas Irigo en Foch-Haras y el widget del tráfico Irigo de los tranvías y líneas de autobús (ilustración generada, no una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-irigo-angers/main/docs/assets/widgets.es.png)

- **Salidas Irigo**: las próximas salidas de una parada, en compacto. Una fila por línea y destino, con sus dos próximas salidas, cada una con su unidad («2 min · 17 min»; la hora a partir de una hora de espera: «23:55 · 00:05»). Una salida de otro día da su día («mañana 05:30») y se muestra entonces sola. Los viajes suprimidos en la próxima hora y las paradas sin servicio se muestran («7 min · suprimido 18:58 · 22 min») y ponen la fila en naranja, como un retraso de 5 minutos o más. Si una fila es demasiado larga, primero se quita la salida siguiente, luego las supresiones: la próxima salida siempre queda. El ajuste **Trayectos mostrados** fija el número de filas. Elige una parada seguida, o escribe cualquier parada (y una línea) en los ajustes del widget. Con **Varias paradas**, un widget muestra varios dispositivos de parada: los de una misma parada se reúnen bajo su nombre; para paradas distintas, cada parada empieza con una fila con su nombre.
- **Tráfico Irigo**: el estado de cada línea, luego las alertas en curso y las de los tres días siguientes, con su periodo. Toca una tarjeta para el texto completo. Las líneas seguidas, las escritas en los ajustes, o los tranvías A, B y C si no sigues ninguna.

### Escenas

Disparadores, una vez por cambio (la primera lectura solo sirve de referencia):

- **Irigo: salida en breve**: una salida en una parada seguida sale dentro de 2, 3, 5, 10, 15 o 20 minutos, contados sobre su estimación en tiempo real.
- **Irigo: salida suprimida**: un viaje de la próxima hora en una parada seguida está suprimido, o no da servicio a la parada.
- **Irigo: línea alterada**: una línea seguida pasa a alterada o muy alterada.
- **Irigo: fin de la incidencia**: ya no hay ninguna incidencia en curso en la línea.
- **Irigo: nuevo aviso de tráfico**: Irigo publica una alerta sobre una línea seguida, en curso o próxima.

Cada uno da una frase lista, `{{triggerEvent.data.summary}}`, y sus valores (línea, destino, hora, retraso, título, texto, inicio y fin…). Las acciones **Irigo: próximas salidas** y **Irigo: tráfico de una línea** devuelven el mismo tipo de valores, para ponerlos en un mensaje o probarlos en una condición.

Ejemplos:

- Cuando el tranvía A hacia Roseraie sale de Foch-Haras dentro de 10 minutos → poner en verde la lámpara de la entrada.
- Cuando se suprime una salida de tu parada, o la línea 8 se desvía → enviar el resumen a tu teléfono antes de salir.
- Cada día laborable a las 7:30 → leer las próximas salidas de tu parada y hacer que las anuncie el altavoz de la cocina.

### Transporte

Solo nube: los datos vienen de internet. El horario una vez al día, el tiempo real de toda la red en una petición, las alertas cada 5 minutos.

## Solución de problemas

- **«Desconocido o ambiguo»**: usa **Buscar una parada** y copia el nombre exacto o un identificador de andén (un nombre presente en dos lugares pide un identificador de andén); para una línea, su nombre como en el vehículo («A», «1», «E20», «N1»).
- **«(teórico)» en una salida**: la salida está a más de una hora (Irigo solo envía estimaciones para la próxima hora), o el viaje aún no se sigue en tiempo real; la hora es la del horario.
- **Ninguna salida en la dirección escrita**: los destinos son los escritos en los vehículos («Roseraie», «Avrillé-Ardenne», «ANGERS Lorraine», «TRÉLAZÉ Quantinière»); vacía la dirección para verlos todos.
- **«Los datos abiertos de Irigo no responden»**: la integración vuelve a intentarlo en cada lectura; mientras tanto, las salidas vienen del horario guardado.
- **Para avisar de un problema**: pulsa **Diagnóstico** y copia las líneas que empiezan por «Irigo diagnostic» de la pestaña Registros en una issue de GitHub o una respuesta en el foro, con las versiones de Gladys y de la integración.
