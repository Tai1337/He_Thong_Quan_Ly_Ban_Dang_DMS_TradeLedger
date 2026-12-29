/**
 * Idempotent, zero-data-loss MySQL schema name synchronizer.
 * Runs BEFORE `prisma db push --skip-generate` in Docker/CI/local setups so that
 * existing Staging/Production databases with legacy names are renamed in place
 * instead of triggering destructive drops in Prisma.
 *
 * Safe on:
 *  - Legacy DB (old names -> renamed cleanly preserving all rows)
 *  - Already-normalized DB (e.g. local dms_npp -> no-op)
 *  - Fresh empty DB (no-op; `prisma db push` creates normalized tables)
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function tableExists(tableName) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    tableName,
  );
  return rows.length > 0;
}

async function columnExists(tableName, columnName) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    tableName,
    columnName,
  );
  return rows.length > 0;
}

async function dropForeignKeysOnColumn(tableName, columnName) {
  const fks = await prisma.$queryRawUnsafe(
    `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL`,
    tableName,
    columnName,
  );
  for (const fk of fks) {
    const name = fk.CONSTRAINT_NAME;
    await prisma.$executeRawUnsafe(`ALTER TABLE \`${tableName}\` DROP FOREIGN KEY \`${name}\``);
    console.log(`[sync-schema-names] Dropped old FK ${tableName}.${name}`);
  }
}

async function main() {
  // 1. order_status_history -> sales_order_status_histories
  if (
    (await tableExists('order_status_history')) &&
    !(await tableExists('sales_order_status_histories'))
  ) {
    await prisma.$executeRawUnsafe(
      `RENAME TABLE \`order_status_history\` TO \`sales_order_status_histories\``,
    );
    console.log('[sync-schema-names] Renamed order_status_history -> sales_order_status_histories');
  }

  // 2. purchase_order_status_history -> purchase_order_status_histories
  if (
    (await tableExists('purchase_order_status_history')) &&
    !(await tableExists('purchase_order_status_histories'))
  ) {
    await prisma.$executeRawUnsafe(
      `RENAME TABLE \`purchase_order_status_history\` TO \`purchase_order_status_histories\``,
    );
    console.log(
      '[sync-schema-names] Renamed purchase_order_status_history -> purchase_order_status_histories',
    );
  }

  // 3. purchase_order_status_histories.changed_by_id -> changed_by
  if (
    (await tableExists('purchase_order_status_histories')) &&
    (await columnExists('purchase_order_status_histories', 'changed_by_id')) &&
    !(await columnExists('purchase_order_status_histories', 'changed_by'))
  ) {
    await dropForeignKeysOnColumn('purchase_order_status_histories', 'changed_by_id');
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`purchase_order_status_histories\` CHANGE COLUMN \`changed_by_id\` \`changed_by\` bigint DEFAULT NULL`,
    );
    console.log('[sync-schema-names] Renamed purchase_order_status_histories.changed_by_id -> changed_by');
  }

  // 4. notifications.ref_type -> reference_type
  if (
    (await tableExists('notifications')) &&
    (await columnExists('notifications', 'ref_type')) &&
    !(await columnExists('notifications', 'reference_type'))
  ) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`notifications\` CHANGE COLUMN \`ref_type\` \`reference_type\` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL`,
    );
    console.log('[sync-schema-names] Renamed notifications.ref_type -> reference_type');
  }

  // 5. Normalize notifications.reference_type casing to UPPER_SNAKE_CASE
  if (
    (await tableExists('notifications')) &&
    (await columnExists('notifications', 'reference_type'))
  ) {
    const updated = await prisma.$executeRawUnsafe(
      `UPDATE \`notifications\`
       SET \`reference_type\` = UPPER(\`reference_type\`)
       WHERE \`reference_type\` IS NOT NULL
         AND BINARY \`reference_type\` != BINARY UPPER(\`reference_type\`)`,
    );
    if (Number(updated) > 0) {
      console.log(`[sync-schema-names] Normalized ${updated} notifications.reference_type rows to UPPER_SNAKE_CASE`);
    }
  }

  // 6. Warn if delivery_trips.closed_by has orphaned user IDs (do not silently erase)
  if (
    (await tableExists('delivery_trips')) &&
    (await columnExists('delivery_trips', 'closed_by')) &&
    (await tableExists('users'))
  ) {
    const orphans = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS cnt FROM \`delivery_trips\` dt
       LEFT JOIN \`users\` u ON u.\`id\` = dt.\`closed_by\`
       WHERE dt.\`closed_by\` IS NOT NULL AND u.\`id\` IS NULL`,
    );
    const count = Number(orphans[0]?.cnt ?? 0);
    if (count > 0) {
      console.warn(
        `[sync-schema-names] WARNING: ${count} delivery_trips rows have closed_by referencing missing users.id`,
      );
    }
  }

  console.log('[sync-schema-names] Complete.');
}

main()
  .catch((err) => {
    console.error('[sync-schema-names] Failed:', err.message || err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
