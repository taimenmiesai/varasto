/**
 * Varasto – Google Apps Script -verkkosovellus.
 * Tuotteet tallennetaan tämän laskentataulukon välilehdelle "Tuotteet",
 * kuvat Google Driven kansioon "varasto".
 */

var SHEET_NAME = 'Tuotteet';
var FOLDER_NAME = 'varasto';
var HEADERS = ['ID', 'Nimi', 'Hyllypaikka', 'Hyllypaikka (vanha)', 'Määrä', 'Väri', 'Kuva', 'Kuvien ID:t', 'Lisätty', 'Muokattu', 'Pikkukuva'];
// Hyllypaikka on yksi kenttä (sarake C). Sarake D on vanhasta Hylly + Hyllypaikka -jaosta,
// ja sen arvo liitetään lukiessa sarakkeen C perään.
var COL = { id: 1, name: 2, location: 3, oldSlot: 4, qty: 5, color: 6, photoUrl: 7, photoId: 8, created: 9, updated: 10, thumb: 11 };

function doGet() {
  setup_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Varasto')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/** Aja tämä kerran editorista, jos haluat luoda välilehden ja kansion etukäteen. */
function setup() {
  setup_();
  SpreadsheetApp.getActiveSpreadsheet().toast('Valmis: välilehti "' + SHEET_NAME + '" ja Drive-kansio "' + FOLDER_NAME + '".');
}

// ---------- Kutsut käyttöliittymästä ----------

function listProducts() {
  var sheet = getSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var rows = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
  return rows.filter(function (r) { return r[0] !== ''; }).map(rowToProduct_);
}

/**
 * Lisää tai päivittää tuotteen.
 * p = { id?, name, location, qty, color }
 * photos = null (kuviin ei kosketa) tai {
 *   items: [{ id: "<Driven tiedostotunnus>" } | { base64: "<JPEG ilman data:-etuliitettä>" }, ...],
 *   thumb: pääkuvan (ensimmäisen) pikkukuva data-URL:na tai null, jos pääkuva ei vaihtunut
 * }
 * Kuvien järjestys säilyy; ensimmäinen on pääkuva, jonka pikkukuva näkyy listassa.
 */
function saveProduct(p, photos) {
  var name = String(p.name || '').trim();
  var location = String(p.location || '').trim();
  var qty = parseInt(p.qty, 10);
  if (!name) throw new Error('Nimi puuttuu');
  if (!location) throw new Error('Hyllypaikka puuttuu');
  if (!(qty >= 0)) throw new Error('Määrä ei kelpaa');

  // Uudet kuvat tallennetaan ennen lukitusta, koska Drive-lähetys voi kestää.
  var newIds = null;
  if (photos && photos.items) {
    var folder = null;
    var stamp = Utilities.formatDate(new Date(), 'Europe/Helsinki', 'yyyyMMdd-HHmmss');
    newIds = photos.items.map(function (it, i) {
      if (it.id) return String(it.id);
      if (!it.base64) return '';
      folder = folder || getFolder_();
      var bytes = Utilities.base64Decode(it.base64);
      var fileName = safeName_(name) + '_' + stamp + '_' + (i + 1) + '.jpg';
      return folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', fileName)).getId();
    }).filter(String);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet_();
    var now = new Date();
    var row = p.id ? findRow_(sheet, p.id) : -1;
    var oldIds = [];
    var values;
    if (row > 0) {
      values = sheet.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      oldIds = splitIds_(values[COL.photoId - 1]);
    } else {
      values = new Array(HEADERS.length).fill('');
      values[COL.id - 1] = Utilities.getUuid();
      values[COL.created - 1] = now;
    }
    values[COL.name - 1] = name;
    values[COL.location - 1] = location;
    values[COL.oldSlot - 1] = '';
    values[COL.qty - 1] = qty;
    values[COL.color - 1] = String(p.color || '').trim();
    values[COL.updated - 1] = now;
    if (newIds) {
      values[COL.photoId - 1] = newIds.join(',');
      values[COL.photoUrl - 1] = newIds.length ? 'https://drive.google.com/file/d/' + newIds[0] + '/view' : '';
      if (!newIds.length) values[COL.thumb - 1] = '';
      else if (photos.thumb) values[COL.thumb - 1] = photos.thumb;
    }
    if (row > 0) {
      sheet.getRange(row, 1, 1, HEADERS.length).setValues([values]);
    } else {
      sheet.appendRow(values);
    }
    if (newIds) {
      oldIds.forEach(function (id) { if (newIds.indexOf(id) < 0) trashFile_(id); });
    }
    return rowToProduct_(values);
  } finally {
    lock.releaseLock();
  }
}

function changeQty(id, delta) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet_();
    var row = findRow_(sheet, id);
    if (row < 0) throw new Error('Tuotetta ei löytynyt');
    var cell = sheet.getRange(row, COL.qty);
    var qty = Math.max(0, (parseInt(cell.getValue(), 10) || 0) + Number(delta));
    cell.setValue(qty);
    sheet.getRange(row, COL.updated).setValue(new Date());
    return qty;
  } finally {
    lock.releaseLock();
  }
}

function deleteProduct(id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet_();
    var row = findRow_(sheet, id);
    if (row < 0) return false;
    var ids = splitIds_(sheet.getRange(row, COL.photoId).getValue());
    sheet.deleteRow(row);
    ids.forEach(trashFile_);
    return true;
  } finally {
    lock.releaseLock();
  }
}

/** Palauttaa täysikokoisen kuvan data-URL:na muokkausnäkymää varten. */
function getPhoto(fileId) {
  var blob = DriveApp.getFileById(fileId).getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

// ---------- Apufunktiot ----------

function setup_() {
  getSheet_();
  getFolder_();
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME, 0);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    // Hyllypaikka tekstinä, jotta esim. "03" ei muutu numeroksi 3.
    sheet.getRange('C:D').setNumberFormat('@');
    sheet.hideColumns(COL.oldSlot);
    sheet.hideColumns(COL.id);
    sheet.hideColumns(COL.photoId);
    sheet.hideColumns(COL.thumb);
  }
  return sheet;
}

function getFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('FOLDER_ID');
  if (id) {
    try {
      var f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (e) { /* kansio poistettu, etsitään uudelleen */ }
  }
  var it = DriveApp.getFoldersByName(FOLDER_NAME);
  var folder = null;
  while (it.hasNext()) {
    var c = it.next();
    if (!c.isTrashed()) { folder = c; break; }
  }
  if (!folder) folder = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

function findRow_(sheet, id) {
  var last = sheet.getLastRow();
  if (last < 2) return -1;
  var ids = sheet.getRange(2, COL.id, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) return i + 2;
  }
  return -1;
}

function splitIds_(v) {
  return String(v || '').split(',').map(function (x) { return x.trim(); }).filter(String);
}

function rowToProduct_(r) {
  var ids = splitIds_(r[COL.photoId - 1]);
  return {
    id: String(r[COL.id - 1]),
    name: String(r[COL.name - 1]),
    location: [r[COL.location - 1], r[COL.oldSlot - 1]].map(function (v) { return String(v).trim(); })
      .filter(String).join(' '),
    qty: Number(r[COL.qty - 1]) || 0,
    color: String(r[COL.color - 1]),
    photoUrl: String(r[COL.photoUrl - 1]),
    photoId: ids[0] || '',
    photoIds: ids,
    thumb: String(r[COL.thumb - 1]),
    created: formatDay_(r[COL.created - 1])
  };
}

/** Päivämäärä muodossa päivä.kuukausi.vuosi, esim. 5.12.2026 */
function formatDay_(d) {
  if (!d || typeof d.getTime !== 'function' || isNaN(d.getTime())) return '';
  return Utilities.formatDate(d, 'Europe/Helsinki', 'd.M.yyyy');
}

function trashFile_(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* jo poistettu */ }
}

function safeName_(s) {
  return String(s).replace(/[\\\/:*?"<>|#%]+/g, '_').replace(/\s+/g, '_').slice(0, 40) || 'tuote';
}
