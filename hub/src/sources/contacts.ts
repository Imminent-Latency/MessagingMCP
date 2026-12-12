import { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Normalise a phone number or email so that chat.db handles and Contacts entries compare equal. */
export function normaliseHandle(handle: string): string {
  const h = handle.trim().toLowerCase();
  if (h.includes("@")) return h;
  const digits = h.replace(/\D/g, "");
  // Compare on the last 10 digits so "+1 (415) 555-0100" and "4155550100" match.
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * Read names from the macOS Contacts databases (AddressBook-v22.abcddb files).
 * Returns an empty map if the files are missing or unreadable; names are a nicety, not a requirement.
 */
export function loadContactNames(addressBookDir: string): Map<string, string> {
  const names = new Map<string, string>();
  const files: string[] = [];
  const top = join(addressBookDir, "AddressBook-v22.abcddb");
  if (existsSync(top)) files.push(top);
  const sources = join(addressBookDir, "Sources");
  if (existsSync(sources)) {
    for (const entry of readdirSync(sources)) {
      const f = join(sources, entry, "AddressBook-v22.abcddb");
      if (existsSync(f)) files.push(f);
    }
  }
  for (const file of files) {
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(file, { readOnly: true });
      const display = `TRIM(COALESCE(r.ZFIRSTNAME, '') || ' ' || COALESCE(r.ZLASTNAME, ''))`;
      const rows = db
        .prepare(
          `SELECT p.ZFULLNUMBER AS handle, ${display} AS name, r.ZORGANIZATION AS org
             FROM ZABCDPHONENUMBER p JOIN ZABCDRECORD r ON r.Z_PK = p.ZOWNER
           UNION ALL
           SELECT e.ZADDRESS AS handle, ${display} AS name, r.ZORGANIZATION AS org
             FROM ZABCDEMAILADDRESS e JOIN ZABCDRECORD r ON r.Z_PK = e.ZOWNER`,
        )
        .all() as Array<{ handle: string | null; name: string | null; org: string | null }>;
      for (const row of rows) {
        if (!row.handle) continue;
        const name = row.name || row.org;
        if (name) names.set(normaliseHandle(row.handle), name);
      }
    } catch {
      // Unreadable or a different schema version: skip this file.
    } finally {
      db?.close();
    }
  }
  return names;
}
