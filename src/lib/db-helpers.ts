import type { PostgresQueryMembers } from "@prisma/orm-postgres/runtime";
import type { Contract } from "@/src/prisma/generated/contract";

export type DbClientOrTx = PostgresQueryMembers<Contract>;

export async function ensureUserInventory(
  dbClient: DbClientOrTx,
  userId: string,
) {
  return dbClient.orm.public.Inventory.upsert({
    create: {
      userId,
      name: "Inventario Principal",
      description: null,
    },
    update: {},
    conflictOn: { userId },
  });
}
