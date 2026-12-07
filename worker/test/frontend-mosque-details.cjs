const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'assets/mosque-details.js'), 'utf8'), context);

const row = context.mosqueReportRow({ name: 'مسجد', mujawra: '1', status: 'changed', sortOrder: 4, submitted: {
  totalArea: 120.5, floors: 3, hasWomenArea: true, womenArea: 30, hasAnnexes: true,
  annexes: [{ description: 'محل', closed: true, user: '' }, { description: 'شقة', closed: false, user: 'أحمد' }],
  boundaryEast: 'شارع', lat: 29.8, lng: 31.3,
} }, 0);
assert.equal(row.length, 16);
assert.equal(row[10], 'محل — مغلق | شقة — يستغله: أحمد');
assert.equal(row[7], '30 م²');
assert.equal(row[15], 'https://www.google.com/maps?q=29.8,31.3');
// لم تُسلَّم: لا تظهر بيانات المسودة في التقرير
assert.equal(context.mosqueReportRow({ name: 'م', status: 'draft', details: { totalArea: 5 }, submitted: null }, 0).slice(4).join(''), '');

const csv = context.toExcelCsv(['a'], [['=1+1'], [' @cmd'], ['قال "نعم", ثم'], ['-2']]);
assert.ok(csv.startsWith('\uFEFF'));
assert.ok(csv.includes('"\'=1+1"') && csv.includes('"\' @cmd"') && csv.includes('"\'-2"'));
assert.ok(csv.includes('"قال ""نعم"", ثم"'));
assert.equal(context.toLatinDigits('١٢٫٥'), '12.5');
console.log('PASS mosque details report and export helpers');
