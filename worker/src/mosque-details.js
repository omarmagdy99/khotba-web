// بيانات المسجد التفصيلية: يملأها مسؤول المسجد، وتتابعها الإدارة.
// draft = آخر حفظ، submitted = آخر نسخة اتسلّمت (هي اللي تطلع في التقارير).

import { one, all, run } from './db.js';
import { ok_, err_, nowIso_ } from './util.js';
import { mosqueAuth_ } from './mosque-portal.js';

const BOUNDARIES = {
  boundaryEast: 'الحد الشرقي',
  boundaryWest: 'الحد الغربي',
  boundaryNorth: 'الحد البحري',
  boundarySouth: 'الحد القبلي',
};
const MAX_ANNEXES = 20;

class Invalid extends Error {}

function digits(value) {
  return String(value ?? '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٫]/g, '.')
    .trim();
}

function number(value, label, max, integer) {
  const text = digits(value);
  if (!text) return null;
  const n = Number(text);
  if (!(integer ? /^\d+$/ : /^\d+(\.\d+)?$/).test(text) || n <= 0 || n > max) {
    throw new Invalid(`${label}: اكتب رقم صحيح أكبر من صفر`);
  }
  return n;
}

function text(value, label, max) {
  const s = String(value ?? '').trim();
  if (s.length > max) throw new Invalid(`${label}: الكلام أطول من ${max} حرف`);
  return s;
}

const yesNo = value => (value === true || value === false ? value : null);

function coordinate(value, max) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n) > max) throw new Invalid('الموقع غير صحيح');
  return n;
}

function mapLink(value) {
  const s = text(value, 'لينك الموقع', 500);
  if (!s) return '';
  let url;
  try { url = new URL(s); } catch { url = null; }
  const host = url?.hostname || '';
  const google = host === 'maps.app.goo.gl' || (host === 'goo.gl' && url.pathname.startsWith('/maps')) ||
    /^maps\.google\.(com|com\.eg)$/.test(host) ||
    (/^(www\.)?google\.(com|com\.eg)$/.test(host) && url.pathname.startsWith('/maps'));
  if (url?.protocol !== 'https:' || !google) throw new Invalid('الصق لينك من خرائط جوجل يبدأ بـ https');
  return url.href;
}

export function cleanDetails_(input) {
  const d = input && typeof input === 'object' ? input : {};
  const hasWomenArea = yesNo(d.hasWomenArea);
  const hasAnnexes = yesNo(d.hasAnnexes);
  const annexes = hasAnnexes && Array.isArray(d.annexes) ? d.annexes : [];
  if (annexes.length > MAX_ANNEXES) throw new Invalid(`أقصى عدد للملحقات ${MAX_ANNEXES}`);
  const lat = coordinate(d.lat, 90);
  const lng = coordinate(d.lng, 180);
  const hasPoint = lat !== null && lng !== null;
  const out = {
    totalArea: number(d.totalArea, 'المساحة الكلية', 1000000),
    hallArea: number(d.hallArea, 'مساحة صحن المسجد', 1000000),
    floors: number(d.floors, 'عدد الأدوار', 50, true),
    hasWomenArea,
    womenArea: hasWomenArea ? number(d.womenArea, 'مساحة مصلى السيدات', 1000000) : null,
    hasOpenSpace: yesNo(d.hasOpenSpace),
    hasEidYard: yesNo(d.hasEidYard),
    hasAnnexes,
    annexes: annexes.map(a => {
      const closed = yesNo(a?.closed);
      return {
        description: text(a?.description, 'وصف الملحق', 500),
        closed,
        user: closed === true ? '' : text(a?.user, 'اسم المستغل', 120),
      };
    }).filter(a => a.description || a.user || a.closed !== null),
    lat: hasPoint ? lat : null,
    lng: hasPoint ? lng : null,
    accuracy: hasPoint ? Math.round(Math.abs(Number(d.accuracy) || 0)) || null : null,
    mapLink: mapLink(d.mapLink),
  };
  for (const [key, label] of Object.entries(BOUNDARIES)) out[key] = text(d[key], label, 300);
  return out;
}

function missingBoundaries(details) {
  return Object.entries(BOUNDARIES).filter(([key]) => !details[key]).map(([, label]) => label);
}

function view(row) {
  const draft = row?.draft ? JSON.parse(row.draft) : null;
  const submitted = row?.submitted ? JSON.parse(row.submitted) : null;
  const status = !draft ? 'none' : !submitted ? 'draft' : row.draft === row.submitted ? 'submitted' : 'changed';
  return {
    status, version: row?.version || 0, details: draft, submitted,
    updatedAt: row?.updated_at || '', updatedBy: row?.updated_by || '',
    submittedAt: row?.submitted_at || '',
  };
}

const rowFor = (db, id) => one(db, 'SELECT * FROM mosque_details WHERE mosque_id = ?', id);
const conflict = () => err_('CONFLICT', 'البيانات اتعدلت من مكان تاني. اقفل الاستمارة وافتحها من جديد.');

async function save(db, mosqueId, b, actor) {
  let details;
  try {
    details = cleanDetails_(b.details);
  } catch (error) {
    if (error instanceof Invalid) return err_('BAD_REQUEST', error.message);
    throw error;
  }
  const submit = b.submit === true;
  const missing = submit ? missingBoundaries(details) : [];
  if (missing.length) return err_('MISSING_REQUIRED', 'لازم تكتب قبل التسليم: ' + missing.join('، '));

  const version = Number(b.version) || 0;
  const json = JSON.stringify(details);
  const now = nowIso_();
  const result = version === 0
    ? await run(db, `INSERT INTO mosque_details (mosque_id, draft, submitted, version, updated_at, updated_by, submitted_at, submitted_by)
        VALUES (?, ?, ?, 1, ?, ?, ?, ?) ON CONFLICT(mosque_id) DO NOTHING`,
        mosqueId, json, submit ? json : null, now, actor, submit ? now : null, submit ? actor : null)
    : await run(db, `UPDATE mosque_details SET draft = ?, version = version + 1, updated_at = ?, updated_by = ?,
        submitted = COALESCE(?, submitted), submitted_at = COALESCE(?, submitted_at), submitted_by = COALESCE(?, submitted_by)
        WHERE mosque_id = ? AND version = ?`,
        json, now, actor, submit ? json : null, submit ? now : null, submit ? actor : null, mosqueId, version);
  if (!result.meta?.changes) return conflict();
  return ok_(view(await rowFor(db, mosqueId)));
}

// ─────────── مسؤول المسجد: مساجده فقط، وبعد تأكيد هويته

async function managerMosque(db, b) {
  const phone = await mosqueAuth_(db, b.token);
  if (!phone) return { error: err_('UNAUTHENTICATED', 'الجلسة غير صالحة') };
  const account = await one(db, 'SELECT verified_at FROM mosque_accounts WHERE phone = ?', phone);
  if (!account?.verified_at) {
    return { error: err_('NOT_VERIFIED', 'علشان تملأ بيانات المسجد، اطلب من الإدارة «كلمة مرور مؤقتة» وسجّل الدخول بيها.') };
  }
  const mosque = await one(db, 'SELECT id, name, mujawra, address FROM mosques WHERE id = ? AND active = 1 AND manager_phone = ?',
    String(b.mosqueId || ''), phone);
  if (!mosque) return { error: err_('NOT_FOUND', 'المسجد غير مرتبط برقمك') };
  return { phone, mosque };
}

export async function mosqueGetDetails_(db, b) {
  const { error, mosque } = await managerMosque(db, b);
  if (error) return error;
  return ok_({ mosque, ...view(await rowFor(db, mosque.id)) });
}

export async function mosqueSaveDetails_(db, b) {
  const { error, mosque, phone } = await managerMosque(db, b);
  if (error) return error;
  return await save(db, mosque.id, b, 'manager:' + phone);
}

// ─────────── الإدارة (منسق أو مدير)

export async function listMosqueDetails_(db) {
  const rows = await all(db, `SELECT m.id AS mosque_id, m.name, m.mujawra, m.address, m.sort_order,
    d.draft, d.submitted, d.version, d.updated_at, d.updated_by, d.submitted_at
    FROM mosques m LEFT JOIN mosque_details d ON d.mosque_id = m.id
    WHERE m.active = 1 ORDER BY m.sort_order IS NULL, m.sort_order, m.id`);
  return ok_({ mosques: rows.map(r => ({
    mosqueId: r.mosque_id, name: r.name, mujawra: r.mujawra, address: r.address || '',
    sortOrder: r.sort_order || 0, ...view(r),
  })) });
}

export async function saveMosqueDetails_(db, user, b) {
  const mosque = await one(db, 'SELECT id FROM mosques WHERE id = ? AND active = 1', String(b.mosqueId || ''));
  if (!mosque) return err_('NOT_FOUND', 'المسجد غير موجود');
  return await save(db, mosque.id, b, 'staff:' + user.username);
}
