import { defineContract } from '@prisma/orm-postgres/contract-builder';

/**
 * ============================================================================
 * DATA CONTRACT - REGISTRO CONTABLE (PostgreSQL + Prisma 8 + Clerk Auth)
 * ============================================================================
 * 
 * Dominios principales:
 *  1. Inventory & FIFO Valuation (Inventario, Productos, Lotes FIFO, Movimientos, Consolidado P&L)
 *  2. Digital Wallet & Ledger (Cuentas abstractas, Transacciones, Transferencias)
 *  3. Cross-Module Links & Calendar (Vinculación opcional y filtro por movementDate YYYY-MM-DD)
 */

export const contract = defineContract({}, ({ field, model, rel }) => {
  // --------------------------------------------------------------------------
  // DOMINIO 1: INVENTORY & FIFO VALUATION
  // --------------------------------------------------------------------------

  /**
   * Inventario raíz del usuario.
   * Regla de negocio: Exactamente 1 inventario por usuario de Clerk (@@unique([userId])).
   */
  const Inventory = model('Inventory', {
    fields: {
      id: field.id.uuidv7String(),
      userId: field.text(), // ID externo proporcionado por Clerk (aislamiento estricto)
      name: field.text(),
      description: field.text().optional(),
      createdAt: field.temporal.createdAtString(),
      updatedAt: field.temporal.updatedAtString(),
    },
  }).attributes(({ fields, constraints }) => ({
    uniques: [constraints.unique([fields.userId], { name: 'inventory_user_unique' })],
  }));

  /**
   * Catálogo de productos vinculados al inventario.
   */
  const Product = model('Product', {
    fields: {
      id: field.id.uuidv7String(),
      inventoryId: field.uuidString(),
      userId: field.text(), // Desnormalizado para consultas directas y aislamiento seguro
      name: field.text(),
      sku: field.text().optional(),
      description: field.text().optional(),
      unit: field.text(), // Unidad de medida (ej. "UND", "KG", "LTS", "PAQ")
      currentStock: field.decimal(), // Saldo de stock actual acumulado
      minStockAlert: field.decimal().optional(), // Nivel mínimo sugerido de stock
      isActive: field.boolean(), // Soft-delete / archivado lógico
      archivedAt: field.temporal.timestampString().optional(),
      createdAt: field.temporal.createdAtString(),
      updatedAt: field.temporal.updatedAtString(),
    },
  }).attributes(({ fields, constraints }) => ({
    uniques: [constraints.unique([fields.inventoryId, fields.sku], { name: 'product_inv_sku_unique' })],
  })).sql(({ cols, constraints }) => ({
    indexes: [
      constraints.index([cols.userId, cols.isActive], { name: 'product_user_active_idx' }),
      constraints.index([cols.inventoryId], { name: 'product_inventory_idx' }),
    ],
  }));

  /**
   * Lotes de Inventario (Capas de costo FIFO).
   * Cada compra o reposición genera un lote con precio, tasa de cambio y cantidad restante.
   */
  const InventoryBatch = model('InventoryBatch', {
    fields: {
      id: field.id.uuidv7String(),
      inventoryId: field.uuidString(),
      productId: field.uuidString(),
      userId: field.text(),
      batchCode: field.text().optional(), // Código o número de lote físico/fabricación
      initialQuantity: field.decimal(), // Cantidad ingresada originalmente
      remainingQuantity: field.decimal(), // Cantidad disponible para ser consumida por FIFO
      // Trazabilidad bimonetaria y tasa de cambio al momento de compra
      currencyRef: field.text(), // Moneda base/referencia (ej. "USD")
      costUnitRef: field.decimal(), // Costo unitario en moneda referencia
      exchangeRate: field.decimal(), // Tasa de cambio de compra (ej. Bs./USD)
      costUnitLocal: field.decimal(), // Costo unitario en moneda local (costUnitRef * exchangeRate)
      costTotalRef: field.decimal(), // initialQuantity * costUnitRef
      costTotalLocal: field.decimal(), // initialQuantity * costUnitLocal
      // Control de fechas y calendario
      movementDate: field.text(), // Formato YYYY-MM-DD para visualización y filtro en calendario
      receivedAt: field.temporal.createdAtString(), // Marca de tiempo exacta para orden FIFO estricto
      expiresAt: field.temporal.timestampString().optional(), // Fecha de caducidad opcional
      status: field.text(), // "ACTIVE", "DEPLETED", "CANCELLED"
      createdAt: field.temporal.createdAtString(),
      updatedAt: field.temporal.updatedAtString(),
    },
  }).sql(({ cols, constraints }) => ({
    indexes: [
      // Índice compuesto optimizado para el consumo FIFO (lotes activos más antiguos primero)
      constraints.index([cols.productId, cols.status, cols.receivedAt], { name: 'batch_prod_status_recv_idx' }),
      constraints.index([cols.userId, cols.movementDate], { name: 'batch_user_date_idx' }),
    ],
  }));

  /**
   * Movimientos de Inventario (Entradas, Salidas, Ajustes).
   * En salidas/ventas, calcula el ingreso obtenido vs el costo FIFO de los lotes consumidos.
   */
  const InventoryMovement = model('InventoryMovement', {
    fields: {
      id: field.id.uuidv7String(),
      inventoryId: field.uuidString(),
      productId: field.uuidString(),
      userId: field.text(),
      type: field.text(), // "IN_PURCHASE", "OUT_SALE", "OUT_WASTE", "ADJUSTMENT_ADD", "ADJUSTMENT_SUB"
      quantity: field.decimal(), // Cantidad neta movida (siempre positiva)
      // Calendario y tiempo
      movementDate: field.text(), // Formato YYYY-MM-DD (independiente de zonas horarias)
      occurredAt: field.temporal.createdAtString(), // Timestamp cronológico exacto
      concept: field.text(), // Descripción o motivo del movimiento
      notes: field.text().optional(),
      // Métricas financieras para salidas de venta (OUT_SALE)
      salePriceUnitRef: field.decimal().optional(), // Precio de venta unitario en ref (USD)
      saleExchangeRate: field.decimal().optional(), // Tasa de cambio al momento de la venta
      salePriceUnitLocal: field.decimal().optional(), // Precio de venta unitario en Bs.
      saleTotalRef: field.decimal().optional(), // Ingreso bruto venta en ref (USD)
      saleTotalLocal: field.decimal().optional(), // Ingreso bruto venta en Bs.
      fifoCostTotalRef: field.decimal().optional(), // Costo total FIFO acumulado de lotes consumidos (USD)
      fifoCostTotalLocal: field.decimal().optional(), // Costo total FIFO acumulado de lotes consumidos (Bs.)
      netProfitRef: field.decimal().optional(), // Ganancia/pérdida neta de la venta (USD)
      netProfitLocal: field.decimal().optional(), // Ganancia/pérdida neta de la venta (Bs.)
      // Vinculación opcional con la billetera digital (Nullable FK)
      walletTransactionId: field.uuidString().optional(),
      createdAt: field.temporal.createdAtString(),
      updatedAt: field.temporal.updatedAtString(),
    },
  }).sql(({ cols, constraints }) => ({
    indexes: [
      constraints.index([cols.userId, cols.movementDate], { name: 'inv_mov_user_date_idx' }),
      constraints.index([cols.inventoryId, cols.productId, cols.movementDate], { name: 'inv_mov_prod_date_idx' }),
      constraints.index([cols.walletTransactionId], { name: 'inv_mov_wallet_tx_idx' }),
    ],
  }));

  /**
   * Detalle de Asignación / Consumo FIFO.
   * Tabla puente que desglosa de qué lotes específicos se descontaron las unidades de una salida.
   */
  const InventoryMovementAllocation = model('InventoryMovementAllocation', {
    fields: {
      id: field.id.uuidv7String(),
      movementId: field.uuidString(), // FK al movimiento de salida (InventoryMovement)
      batchId: field.uuidString(), // FK al lote de origen (InventoryBatch)
      quantity: field.decimal(), // Cantidad consumida de este lote específico
      unitCostRef: field.decimal(), // Costo unitario histórico en ref de este lote
      unitCostLocal: field.decimal(), // Costo unitario histórico en moneda local
      batchExchangeRate: field.decimal(), // Tasa que tenía el lote al ingresar
      totalCostRef: field.decimal(), // quantity * unitCostRef
      totalCostLocal: field.decimal(), // quantity * unitCostLocal
      createdAt: field.temporal.createdAtString(),
    },
  }).sql(({ cols, constraints }) => ({
    indexes: [
      constraints.index([cols.movementId], { name: 'alloc_mov_idx' }),
      constraints.index([cols.batchId], { name: 'alloc_batch_idx' }),
    ],
  }));

  /**
   * Consolidado Diario de Ganancia / Pérdida de Inventario.
   * Permite consultas instantáneas por día en el modal de calendario sin recalcular
   * miles de movimientos en tiempo real.
   */
  const DailyInventorySummary = model('DailyInventorySummary', {
    fields: {
      id: field.id.uuidv7String(),
      inventoryId: field.uuidString(),
      userId: field.text(),
      movementDate: field.text(), // YYYY-MM-DD
      totalSalesRef: field.decimal(), // Ventas brutas del día (USD)
      totalSalesLocal: field.decimal(), // Ventas brutas del día (Bs.)
      totalFifoCostRef: field.decimal(), // Costo FIFO total de los bienes vendidos (USD)
      totalFifoCostLocal: field.decimal(), // Costo FIFO total de los bienes vendidos (Bs.)
      netProfitRef: field.decimal(), // Ganancia/Pérdida neta del día (USD)
      netProfitLocal: field.decimal(), // Ganancia/Pérdida neta del día (Bs.)
      resultType: field.text(), // "PROFIT" (ganancia > pérdida), "LOSS" (pérdida > ganancia), "BREAK_EVEN"
      itemsSold: field.decimal(), // Total de unidades vendidas en la fecha
      salesCount: field.int(), // Número de operaciones de venta realizadas
      createdAt: field.temporal.createdAtString(),
      updatedAt: field.temporal.updatedAtString(),
    },
  }).attributes(({ fields, constraints }) => ({
    uniques: [constraints.unique([fields.inventoryId, fields.movementDate], { name: 'daily_summary_inv_date_unique' })],
  })).sql(({ cols, constraints }) => ({
    indexes: [
      constraints.index([cols.userId, cols.movementDate], { name: 'daily_summary_user_date_idx' }),
    ],
  }));

  // --------------------------------------------------------------------------
  // DOMINIO 2: DIGITAL WALLET & LEDGER (Billetera Digital Abstracta)
  // --------------------------------------------------------------------------

  /**
   * Cuentas de la billetera digital abstracta (simuladas, sin bancos reales).
   * Un usuario puede tener múltiples cuentas (USD en efectivo, Bancos simulados en Bs, etc.).
   */
  const WalletAccount = model('WalletAccount', {
    fields: {
      id: field.id.uuidv7String(),
      userId: field.text(), // Clerk User ID
      name: field.text(), // Ej. "Efectivo USD", "Banco Mercantil Simulado", "Banesco Bs."
      type: field.text(), // "CASH", "BANK", "DIGITAL_WALLET", "SAVINGS", "OTHER"
      currency: field.text(), // "USD", "VES", "EUR", "USDT"
      currentBalance: field.decimal(), // Saldo simulado actual
      initialBalance: field.decimal(), // Saldo inicial configurado
      description: field.text().optional(),
      color: field.text().optional(), // Código de color hexadecimal para la UI
      icon: field.text().optional(), // Identificador de icono de Lucide
      isActive: field.boolean(), // Permite archivar en lugar de borrar si tiene transacciones
      archivedAt: field.temporal.timestampString().optional(),
      createdAt: field.temporal.createdAtString(),
      updatedAt: field.temporal.updatedAtString(),
    },
  }).sql(({ cols, constraints }) => ({
    indexes: [
      constraints.index([cols.userId, cols.isActive], { name: 'wallet_acc_user_active_idx' }),
    ],
  }));

  /**
   * Movimientos y transacciones de billetera (Libro Mayor).
   * Registra ingresos, egresos y transferencias entre cuentas abstractas.
   */
  const WalletTransaction = model('WalletTransaction', {
    fields: {
      id: field.id.uuidv7String(),
      accountId: field.uuidString(), // Cuenta afectada
      userId: field.text(),
      type: field.text(), // "INCOME", "EXPENSE", "TRANSFER_OUT", "TRANSFER_IN", "ADJUSTMENT"
      amount: field.decimal(), // Monto de la transacción (positivo)
      currency: field.text(), // Moneda del movimiento
      exchangeRate: field.decimal(), // Tasa aplicada en la operación (default 1.0)
      amountEquivalent: field.decimal().optional(), // Monto convertido según tasa
      movementDate: field.text(), // YYYY-MM-DD para filtrado exacto en el calendario
      occurredAt: field.temporal.createdAtString(), // Timestamp cronológico exacto
      category: field.text().optional(), // Ej. "Ventas", "Mercancía", "Servicios", "Nómina"
      description: field.text(), // Concepto o justificación de la transacción
      // Soporte para calculadora / transferencias entre cuentas abstractas
      transferLinkId: field.uuidString().optional(), // UUID compartido entre TRANSFER_OUT y TRANSFER_IN
      destinationAccountId: field.uuidString().optional(), // Cuenta contraparte en una transferencia
      createdAt: field.temporal.createdAtString(),
      updatedAt: field.temporal.updatedAtString(),
    },
  }).sql(({ cols, constraints }) => ({
    indexes: [
      constraints.index([cols.userId, cols.movementDate], { name: 'wallet_tx_user_date_idx' }),
      constraints.index([cols.accountId, cols.movementDate], { name: 'wallet_tx_acc_date_idx' }),
      constraints.index([cols.transferLinkId], { name: 'wallet_tx_transfer_link_idx' }),
    ],
  }));

  // --------------------------------------------------------------------------
  // RELACIONES Y ENLACES ENTRE MÓDULOS
  // --------------------------------------------------------------------------

  return {
    models: {
      Inventory: Inventory.relations({
        products: rel.hasMany(Product, { by: 'inventoryId' }),
        batches: rel.hasMany(InventoryBatch, { by: 'inventoryId' }),
        movements: rel.hasMany(InventoryMovement, { by: 'inventoryId' }),
        dailySummaries: rel.hasMany(DailyInventorySummary, { by: 'inventoryId' }),
      }),
      Product: Product.relations({
        inventory: rel.belongsTo(Inventory, { from: 'inventoryId', to: 'id' }),
        batches: rel.hasMany(InventoryBatch, { by: 'productId' }),
        movements: rel.hasMany(InventoryMovement, { by: 'productId' }),
      }),
      InventoryBatch: InventoryBatch.relations({
        inventory: rel.belongsTo(Inventory, { from: 'inventoryId', to: 'id' }),
        product: rel.belongsTo(Product, { from: 'productId', to: 'id' }),
        allocations: rel.hasMany(InventoryMovementAllocation, { by: 'batchId' }),
      }),
      InventoryMovement: InventoryMovement.relations({
        inventory: rel.belongsTo(Inventory, { from: 'inventoryId', to: 'id' }),
        product: rel.belongsTo(Product, { from: 'productId', to: 'id' }),
        allocations: rel.hasMany(InventoryMovementAllocation, { by: 'movementId' }),
        walletTransaction: rel.belongsTo(WalletTransaction, { from: 'walletTransactionId', to: 'id' }),
      }),
      InventoryMovementAllocation: InventoryMovementAllocation.relations({
        movement: rel.belongsTo(InventoryMovement, { from: 'movementId', to: 'id' }),
        batch: rel.belongsTo(InventoryBatch, { from: 'batchId', to: 'id' }),
      }),
      DailyInventorySummary: DailyInventorySummary.relations({
        inventory: rel.belongsTo(Inventory, { from: 'inventoryId', to: 'id' }),
      }),
      WalletAccount: WalletAccount.relations({
        transactions: rel.hasMany(WalletTransaction, { by: 'accountId' }),
      }),
      WalletTransaction: WalletTransaction.relations({
        account: rel.belongsTo(WalletAccount, { from: 'accountId', to: 'id' }),
        inventoryMovements: rel.hasMany(InventoryMovement, { by: 'walletTransactionId' }),
      }),
    },
  };
});
