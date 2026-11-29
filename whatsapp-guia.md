# WhatsApp en Courier Local

Se usa la **API oficial de Meta (Cloud API)**, directa, sin intermediarios.

## Cómo funciona el día
1. **Importar listado**: se sube el Excel de la oficina.
2. **Escanear**: se toca el nombre del repartidor y se escanean sus paquetes. Cada escaneo le manda
   al cliente el aviso con el teléfono de ese repartidor y le pide ubicación y hora.
3. El cliente responde ("entre 2 y 4" y su ubicación) y recibe un solo mensaje de cierre.
4. Cuando ya no hay nada que pedirle, el sistema lo manda con su repartidor (máximo una vez al día).
5. Si un aviso no salió (fuera de horario, sin teléfono, error): **Paquetes → Enviar avisos**, o
   escanear otra vez.

Cada repartidor necesita su teléfono cargado. Si un paquete ya avisado se escanea para otro
repartidor, el cliente recibe el aviso del cambio. Reasignar desde **Repartidores** no avisa.

## Variables (`app/.env.local` o Vercel)
| Variable | Qué es |
|---|---|
| `META_ACCESS_TOKEN` | Token permanente del usuario del sistema |
| `META_PHONE_NUMBER_ID` | Id del número en Meta |
| `META_WABA_ID` | Id de la cuenta de mensajes (para crear plantillas) |
| `META_APP_SECRET` | Clave secreta de la app (firma del webhook) |
| `META_VERIFY_TOKEN` | Palabra propia para verificar el webhook |

Sin token y phone number id la app queda en **modo de prueba**: no sale ningún mensaje.

## Webhook
En la app de Meta → WhatsApp → Configuración: URL `https://<tu-dominio>/api/webhooks/meta`, el mismo
`META_VERIFY_TOKEN`, y suscribir el campo `messages`. La app debe estar enlazada a la cuenta
(`POST /{WABA_ID}/subscribed_apps`).

## Plantillas
    node scripts/crear-plantillas.mjs            # vista previa
    node scripts/crear-plantillas.mjs --enviar   # las manda a Meta para aprobación

Sin plantilla aprobada no se puede escribir primero a un cliente.

## Límites
Mientras el negocio no esté verificado: **250 personas nuevas cada 24 horas**.
Horario de envío: `ENVIO_HORA_DESDE` a `ENVIO_HORA_HASTA` (8 a 19).
