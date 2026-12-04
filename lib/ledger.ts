import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { statement, type Account, type Transfer } from './accounts';

let connection: SQLiteDatabase | undefined;
function database() {
  if (!connection) {
    const db = openDatabaseSync('expowallet-accounts.db');
    db.execSync("CREATE TABLE IF NOT EXISTS transfers(id TEXT PRIMARY KEY, source TEXT NOT NULL CHECK(source IN ('spending','savings')), cents INTEGER NOT NULL CHECK(cents > 0), date TEXT NOT NULL)");
    connection = db;
  }
  return connection;
}

export function readTransfers() {
  return database().getAllSync<Transfer>('SELECT * FROM transfers ORDER BY rowid DESC');
}

export function postTransfer(id: string, source: Account, cents: number) {
  const db = database();
  db.withTransactionSync(() => {
    const existing = db.getFirstSync<Transfer>('SELECT * FROM transfers WHERE id = ?', id);
    if (existing && existing.source === source && existing.cents === cents) return;
    if (existing) throw Error('This transfer reference has already been used.');
    if (!Number.isSafeInteger(cents) || cents <= 0) throw Error('Enter a positive amount.');
    if (cents > statement(source, readTransfers()).balance) throw Error('This amount exceeds your available balance.');
    db.runSync('INSERT INTO transfers VALUES (?, ?, ?, ?)', id, source, cents, new Date().toISOString());
  });
}
