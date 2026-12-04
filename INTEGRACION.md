# Conexión de la base de datos

1. Añade una URL válida de PostgreSQL a `DATABASE_URL` en Vars del proyecto, para los entornos que vayas a utilizar. No incluyas credenciales en el repositorio.
2. Comprueba que la base tenga los modelos y columnas de `src/prisma/contract.prisma`. Antes de usar datos reales, revisa y aplica los cambios del contrato mediante el flujo de migraciones de Prisma 8 del proyecto; no se han aplicado migraciones a ninguna base de datos en esta implementación.
3. Mantén sincronizados `src/prisma/contract.ts` y los artefactos generados cuando cambies el contrato. El cliente está en `src/prisma/db.ts` y usa Prisma ORM 8; `db.transaction` es el equivalente transaccional utilizado aquí.
4. Clerk debe estar configurado para el dominio y entorno de despliegue. Cada acción exige sesión y limita las consultas al `userId` autenticado.

Las ventas toman el costo de lotes en USD, convierten a VES con la tasa indicada y abonan una cuenta USD o VES. Las transferencias usan una tasa expresada como unidades de destino por unidad de origen. Las cantidades y valores decimales se reciben como texto; no se convierten a números binarios. Verifica las operaciones con una base de pruebas y revisa las restricciones del esquema antes de utilizar datos reales.
