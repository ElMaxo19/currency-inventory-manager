#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2c53f8e505613541dda0de4ebeaf62bc480cecfea6e37dc5f34ceb44bb7f0d65/contract';
import startContract from '../../snapshots/2c53f8e505613541dda0de4ebeaf62bc480cecfea6e37dc5f34ceb44bb7f0d65/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8a73cb6fb057d60627c7e8154318f76286847475346e73fb2d00b64ab53f2b12/contract';
import endContract from '../../snapshots/8a73cb6fb057d60627c7e8154318f76286847475346e73fb2d00b64ab53f2b12/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropTable({ schema: 'public', table: 'Post' }),
      this.dropTable({ schema: 'public', table: 'User' }),
      this.createTable({
        schema: 'public',
        table: 'DailyInventorySummary',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('inventoryId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('itemsSold', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('movementDate', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('netProfitLocal', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('netProfitRef', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('resultType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('salesCount', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('totalFifoCostLocal', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('totalFifoCostRef', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('totalSalesLocal', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('totalSalesRef', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Inventory',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'InventoryBatch',
        columns: [
          col('batchCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('costTotalLocal', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('costTotalRef', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('costUnitLocal', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('costUnitRef', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('currencyRef', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('exchangeRate', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('expiresAt', 'timestamp', { codecRef: { codecId: 'pg/timestamp-string@1' } }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('initialQuantity', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('inventoryId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('movementDate', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('productId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('receivedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('remainingQuantity', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'InventoryMovement',
        columns: [
          col('concept', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('fifoCostTotalLocal', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('fifoCostTotalRef', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('inventoryId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('movementDate', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('netProfitLocal', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('netProfitRef', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('notes', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('occurredAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('productId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('quantity', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('saleExchangeRate', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('salePriceUnitLocal', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('salePriceUnitRef', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('saleTotalLocal', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('saleTotalRef', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('walletTransactionId', 'character(36)', {
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'InventoryMovementAllocation',
        columns: [
          col('batchExchangeRate', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('batchId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('movementId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('quantity', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('totalCostLocal', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('totalCostRef', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('unitCostLocal', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('unitCostRef', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Product',
        columns: [
          col('archivedAt', 'timestamp', { codecRef: { codecId: 'pg/timestamp-string@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('currentStock', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('inventoryId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('isActive', 'bool', { notNull: true, codecRef: { codecId: 'pg/bool@1' } }),
          col('minStockAlert', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sku', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('unit', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'WalletAccount',
        columns: [
          col('archivedAt', 'timestamp', { codecRef: { codecId: 'pg/timestamp-string@1' } }),
          col('color', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('currentBalance', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('icon', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('initialBalance', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('isActive', 'bool', { notNull: true, codecRef: { codecId: 'pg/bool@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'WalletTransaction',
        columns: [
          col('accountId', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('amount', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('amountEquivalent', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('category', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('destinationAccountId', 'character(36)', {
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('exchangeRate', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('movementDate', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('occurredAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('transferLinkId', 'character(36)', {
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'DailyInventorySummary',
        constraint: 'daily_summary_inv_date_unique',
        columns: ['inventoryId', 'movementDate'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Inventory',
        constraint: 'inventory_user_unique',
        columns: ['userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Product',
        constraint: 'product_inv_sku_unique',
        columns: ['inventoryId', 'sku'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'DailyInventorySummary',
        index: 'daily_summary_user_date_idx_7e041d81',
        columns: ['userId', 'movementDate'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryBatch',
        index: 'batch_prod_status_recv_idx_23713e97',
        columns: ['productId', 'status', 'receivedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryBatch',
        index: 'batch_user_date_idx_7e041d81',
        columns: ['userId', 'movementDate'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryMovement',
        index: 'inv_mov_prod_date_idx_77ab43ec',
        columns: ['inventoryId', 'productId', 'movementDate'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryMovement',
        index: 'inv_mov_user_date_idx_7e041d81',
        columns: ['userId', 'movementDate'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryMovement',
        index: 'inv_mov_wallet_tx_idx_fdab26f0',
        columns: ['walletTransactionId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryMovementAllocation',
        index: 'alloc_batch_idx_84d4b0b9',
        columns: ['batchId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryMovementAllocation',
        index: 'alloc_mov_idx_ea05ffce',
        columns: ['movementId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Product',
        index: 'product_inventory_idx_367f33d0',
        columns: ['inventoryId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Product',
        index: 'product_user_active_idx_c5d1c334',
        columns: ['userId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WalletAccount',
        index: 'wallet_acc_user_active_idx_c5d1c334',
        columns: ['userId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WalletTransaction',
        index: 'wallet_tx_acc_date_idx_0f83bece',
        columns: ['accountId', 'movementDate'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WalletTransaction',
        index: 'wallet_tx_transfer_link_idx_78a2576c',
        columns: ['transferLinkId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WalletTransaction',
        index: 'wallet_tx_user_date_idx_7e041d81',
        columns: ['userId', 'movementDate'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
