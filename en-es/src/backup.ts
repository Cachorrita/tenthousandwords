// Keeping progress safe: backup files, the backup reminder, and asking the browser not to clear our data.
import { DAY, db, saveSettings, settings } from './db';

/** Download all progress as a JSON file and remember when it was done. */
export async function exportBackup() {
  const now = Date.now();
  await saveSettings({ lastBackup: now, backupSnooze: null });
  const data = { app: 'spanish-fsrs', version: 1, exported: new Date(now).toISOString(), settings, cards: await db.cards.toArray(), logs: await db.logs.toArray() };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = document.createElement('a');
  const d = new Date(now), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  a.href = url; a.download = `spanish-fsrs-backup-${day}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const REMIND_EVERY = 14 * DAY;
const MIN_REVIEWS = 30;   // nothing worth backing up before this

/** True when it's time to nudge: some real progress, and no backup (or snooze) in the last two weeks. */
export async function backupDue(now = Date.now()) {
  if (settings.backupSnooze && settings.backupSnooze > now) return false;
  if (settings.lastBackup) return now - settings.lastBackup >= REMIND_EVERY;
  if (await db.logs.count() < MIN_REVIEWS) return false;
  const first = await db.logs.orderBy('review').first();
  return !!first && now - first.review >= REMIND_EVERY;
}

export const snoozeBackup = () => saveSettings({ backupSnooze: Date.now() + 7 * DAY });

/**
 * Ask the browser to keep this site's data even when the device is low on space.
 * Chrome/Android decide on their own (more likely once the app is on the Home Screen); Firefox may ask the user.
 */
export async function requestPersistence() {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist().catch(() => false);
}

export async function isPersistent() {
  return !!(await navigator.storage?.persisted?.().catch(() => false));
}
