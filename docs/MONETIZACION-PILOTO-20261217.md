# Edwin CRM — monetización piloto (17/12/2026)

## Propuesta inicial (validación de mercado, no oferta contractual)

| Plan comercial | Mensualidad referencial PEN | Segmento |
|---|---:|---|
| Emprendedor | 49 | Pequeño negocio |
| Profesional | 99 | Especialistas |
| Agencia | 199 | Agencias |

Los nombres comerciales se mantienen separados de los permisos actuales Free/Premium. Ningún plan de esta propuesta concede integraciones, usuarios adicionales o acceso automáticamente.

Meta de validación: cinco empresas que acepten el alcance y el precio tras una demo, con activación asistida solo después de pasar los controles de PRELANZAMIENTO-PILOTO-CRM.md. A cinco clientes del plan Profesional: S/495 brutos/mes (hipótesis, no ingresos reales). Priorizar demostraciones individuales con contactos autorizados; no enviar campañas ni activar cobros desde el código.

## Código de este lote

- Presentación de los tres planes y borrador de mensaje que el interesado copia y comparte por su canal habitual. No captura, almacena o transmite datos del interesado. No es una lista de espera ni checkout.
- Acceso desde Centro de administración → Ingresos piloto. Interfaz consulta la sesión, las empresas autorizadas y el historial del negocio seleccionado.
- API de registro administrativo: deniega a no-administradores, comprueba empresa usando el JWT y RLS antes de usar la credencial de servicio, valida período y plan, deriva importe/moneda en servidor, rechaza duplicados por empresa/período, registra operador y fecha.
- Migración propuesta: tabla privada, sin permisos de anon/authenticated, con acceso select/insert restringido al rol de servicio. No se aplica automáticamente.
- El módulo no cobra, factura, cancela, renueva ni activa planes/entitlements. El importe es el declarado como verificado por el administrador, no conciliación bancaria.

## Activación y pruebas

**No habilitar PILOT_BILLING_ENABLED=true en producción hasta** tener autorización del responsable, aplicar y verificar la migración en un entorno de prueba, validar que solo administradores con permiso de empresa acceden al registro; comprobar dos negocios, duplicación concurrente y errores de red. El flag está ausente del archivo de configuración y la API devuelve 503 sin él. No cambiar secretos ni RLS existentes.

Antes de registrar dinero real: acordar condiciones económicas, comprobantes, canal de pago externo y proceso de correcciones/reembolsos con responsables autorizados. El ledger es de solo inserción; las correcciones/reversiones requieren un diseño auditado antes de su uso operativo. No registrar datos bancarios ni pagos parciales; el prototipo admite únicamente el importe del plan por período. Verificar además las pruebas de registro, aislamiento de datos e integración del pre-lanzamiento previo.

## Siguiente sprint

1. Confirmar despliegue real, email de registro y onboarding con cuentas sintéticas autorizadas.
2. Verificar aislamiento multiempresa e integraciones en una cuenta de prueba.
3. Validar alcance/precio con cinco prospectos; definir canal comercial autorizado.
4. Aprobar procedimiento de cobro, conciliación y reversión; integrar una pasarela en sandbox con webhooks autenticados, deduplicación y cancelación antes de lanzar suscripciones recurrentes.
5. Instrumentar conversiones, activaciones y retención con consentimiento y fuentes verificadas.
