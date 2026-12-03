# Conexion con Supabase

Este proyecto ya puede usar Supabase como base principal de Postgres.

## Variables recomendadas

Usa `.env.local` con estas variables:

```env
SUPABASE_DB_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres
POSTGRES_SSL=true
POSTGRES_POOL_MAX=10
AUTH_SESSION_SECRET=replace-with-a-long-random-secret
```

Notas:

- `SUPABASE_DB_URL` es ahora la variable recomendada.
- `POSTGRES_URL` sigue siendo compatible por retrocompatibilidad.
- `POSTGRES_SSL=true` es lo normal para Supabase.

## Probar la conexion

Con la app levantada, revisa:

- `GET /api/health/db`

Si todo esta bien, debe responder con `ok: true`.

## Cargar el esquema

Abre el SQL Editor de Supabase y ejecuta el contenido de:

- `src/lib/postgres-schema.sql`

### Actualizar una base existente

Ejecuta las migraciones de `src/lib/migrations` en orden numérico con una conexión administrativa. La migración `003-business-rls.sql` habilita RLS en las tablas de BodegaStore, retira los permisos directos de `PUBLIC`, `anon` y `authenticated`, y concede al rol `bodegastore_backend` los permisos que usa el servidor. El acceso de los usuarios de BodegaStore sigue usando la sesión de la aplicación.

Para que el servidor también quede sujeto a RLS, usa en `SUPABASE_DB_URL` un usuario de PostgreSQL dedicado, miembro de `bodegastore_backend`, sin `BYPASSRLS` y sin propiedad sobre las tablas. Crea ese usuario con una contraseña generada en tu gestor de secretos y concede la membresía con `GRANT bodegastore_backend TO bodegastore_web;` si eliges `bodegastore_web` como nombre. Con el pooler compartido de Supabase, usa el formato de usuario `bodegastore_web.[PROJECT-REF]`. Reserva la conexión administrativa para aplicar migraciones.

## Flujo recomendado

1. Crear el proyecto en Supabase.
2. Copiar la cadena de conexion de Postgres.
3. Pegarla en `.env.local` como `SUPABASE_DB_URL`.
4. Ejecutar `src/lib/postgres-schema.sql`.
5. Levantar la app.
6. Validar `GET /api/health/db`.
7. Crear el administrador inicial desde login.
