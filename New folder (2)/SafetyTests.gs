/** RUN: Store Setup → Run safety tests. TEST database only. Checks the staff discount limit, row growth and backup. */
function runSafetyTests() {
  var ui = SpreadsheetApp.getUi();
  if (props_().getProperty('MODE') !== 'TEST') { ui.alert('Refused: TEST database only.'); return; }
  KEEP_CACHE_ = false; cleanTestDebris_();
  var out = [], tag = String(Date.now()).slice(-6), n = 0;
  var A = { user: { Role: 'ADMIN', Username: 'zt' } }, S = { user: { Role: 'STAFF', Username: 'zs' } };
  var oldPct = Number(getSetting_('StaffMaxDiscountPct', 0)) || 0;
  function req() { return { requestKey: 'sf' + tag + '-' + (++n) }; }
  function t(name, fn) { try { out.push((fn() === false ? 'FAIL  ' : 'PASS  ') + name); } catch (e) { out.push('FAIL  ' + name + ' → ' + e.message); } }
  function fails(fn, code) { try { fn(); } catch (e) { return e.code === code; } return false; }
  function limit(v) { Settings_update(A, { values: { StaffMaxDiscountPct: v } }); }
  var prod = Inventory_create(A, { sku: 'sf' + tag, name: 'Safety item ' + tag, unit: 'pcs', sellingPrice: 10000 }).productId;
  Inventory_adjust(A, { reasonCode: 'FOUND', reasonNote: 'Test stock', items: [{ productId: prod, qtyChange: 20000, unitCost: 5000 }] }, req());
  function sell(ctx, lineDisc, invDisc, paid) {
    return Sales_create(ctx, { items: [{ productId: prod, qty: 1000, discount: lineDisc }], invoiceDiscount: invDisc, payments: paid ? [{ method: 'CASH', amount: paid }] : [] }, req());
  }
  try {
    t('D1 Limit 0: staff cannot give a line or invoice discount', function () {
      limit(0); return fails(function () { sell(S, 1, 0, 9999); }, 'FORBIDDEN') && fails(function () { sell(S, 0, 10000, 0); }, 'FORBIDDEN');
    });
    t('D2 Limit 0: staff can still sell at full price', function () { return sell(S, 0, 0, 10000).total === 10000; });
    t('D3 Limit 10%: exactly 10% allowed; line plus invoice above 10% refused; quote refused too', function () {
      limit(10);
      var ok = sell(S, 500, 500, 9000).total === 9000;
      return ok && fails(function () { sell(S, 500, 501, 8999); }, 'FORBIDDEN') && fails(function () { Sales_quote(S, { items: [{ productId: prod, qty: 1000 }], invoiceDiscount: 2000 }); }, 'FORBIDDEN');
    });
    t('D4 Admin is not limited', function () { return sell(A, 0, 5000, 5000).total === 5000; });
    t('D5 Limit above 100 is refused', function () { return fails(function () { limit(101); }, 'BAD_INPUT'); });
    t('G1 Writing past the last row adds rows and keeps text columns', function () {
      var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.insertSheet('zz_probe_' + tag);
      try {
        var max = sh.getMaxRows(); ensureRows_(sh, 'Customers', max + 1);
        sh.getRange(max + 1, 3).setValue('01712345678'); SpreadsheetApp.flush();
        return sh.getMaxRows() > max && String(sh.getRange(max + 1, 3).getValues()[0][0]) === '01712345678';
      } finally { ss.deleteSheet(sh); }
    });
    t('B1 A backup copy is created', function () {
      var f = DriveApp.getFileById(backupDatabase()), ok = f.getName().indexOf(BACKUP_PREFIX) === 0; f.setTrashed(true); return ok;
    });
  } finally { limit(oldPct); }
  var bad = out.filter(function (r) { return r.indexOf('FAIL') === 0; }).length;
  ui.alert('Safety tests: ' + (out.length - bad) + ' passed, ' + bad + ' failed\n\n' + out.join('\n'));
}