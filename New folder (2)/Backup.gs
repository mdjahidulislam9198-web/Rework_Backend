/**
 * ═══ Backup.gs: DAILY COPY OF THE DATABASE ═══
 * WHAT:    Copies the whole spreadsheet into the private Drive "Backups" folder and keeps the newest BACKUP_KEEP copies.
 * SETUP:   Store Setup → Turn on daily backup (once per database). Store Setup → Back up now makes one at once.
 * RESTORE: see RESTORE.md. The secret PEPPER stays in Script Properties and is NOT part of a backup.
 */
var BACKUP_KEEP = 30;
var BACKUP_PREFIX = 'Backup ';

function backupDatabase() {
  var P = props_(), folderId = P.getProperty('FOLDER_BACKUPS'), id = P.getProperty('SPREADSHEET_ID');
  if (!folderId || !id) throw err_('NOT_SETUP', 'Run Store Setup → Set up database first.');
  var folder = DriveApp.getFolderById(folderId);
  var name = BACKUP_PREFIX + P.getProperty('MODE') + ' ' + Utilities.formatDate(new Date(), 'Asia/Dhaka', 'yyyy-MM-dd HH-mm-ss');
  // Under the lock, so a half-written sale is never copied.
  var copyId = withLock_(function () { return DriveApp.getFileById(id).makeCopy(name, folder).getId(); });
  pruneBackups_(folder);
  return copyId;
}
// Names end in a sortable date, so sorting by name is sorting by age. Other files in the folder are left alone.
function pruneBackups_(folder) {
  var it = folder.getFiles(), all = [];
  while (it.hasNext()) { var f = it.next(); if (f.getName().indexOf(BACKUP_PREFIX) === 0 && !f.isTrashed()) all.push(f); }
  all.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  all.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
}
function backupNow() {
  backupDatabase();
  SpreadsheetApp.getUi().alert('Backup saved in the Drive "Backups" folder.');
}
function installDailyBackup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backupDatabase') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupDatabase').timeBased().everyDays(1).atHour(2).create();
  backupDatabase();
  SpreadsheetApp.getUi().alert('Daily backup is on (about 2 a.m.). A first copy has been saved now.');
}