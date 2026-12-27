const prisma = require('../db');
const { assess, categories, OTHER } = require('./classification');

class WorkflowError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new WorkflowError(status, message); };

function id(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[1-9]\d*$/.test(value))) fail(400, 'Invalid record ID.');
  const result = Number(value);
  if (!Number.isInteger(result) || result <= 0 || result > 2147483647) fail(400, 'Invalid record ID.');
  return result;
}

function text(value, max, required = false) {
  const result = typeof value === 'string' ? value.trim() : '';
  if ((required && !result) || result.length > max) fail(400, `Enter valid text of at most ${max} characters.`);
  return result;
}

function date(value) {
  if (!value) return null;
  const result = typeof value === 'string' ? new Date(value) : new Date(NaN);
  if (Number.isNaN(result.getTime()) || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && result.toISOString().slice(0, 10) !== value)) fail(400, 'Enter a valid date.');
  return result;
}

function draftFields(body) {
  const opposingParties = body.opposingParties ?? [];
  if (!Array.isArray(opposingParties) || opposingParties.length > 30) fail(400, 'Enter up to 30 opposing parties.');
  return {
    title: text(body.title, 160, true), description: text(body.description, 10000, true),
    jurisdiction: text(body.jurisdiction, 100, true), location: text(body.location, 100, true),
    details: text(body.details, 5000), importantDate: date(body.importantDate),
    opposingParties: [...new Set(opposingParties.map((name) => text(name, 150, true)))],
  };
}

function category(value) {
  if (!categories.includes(value)) fail(400, 'Choose a case category.');
  return value;
}

// For the "Other" category the client's own description of the area of law is
// kept as the first line of the case details, so lawyers and administrators see it.
const AREA_PREFIX = 'Area of law: ';
function otherArea(value) {
  const area = typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim() : '';
  if (area.length < 2) fail(400, 'Enter the area of law, for example Immigration or Tax appeal.');
  if (area.length > 60) fail(400, 'Keep the area of law to 60 characters or fewer.');
  return area;
}
function areaOfLaw(details = '') {
  const line = String(details).split('\n', 1)[0];
  return line.startsWith(AREA_PREFIX) ? line.slice(AREA_PREFIX.length).trim() : '';
}

const transitions = {
  submit: { actor: 'client', from: ['DRAFT'], to: 'SUBMITTED' },
  assess: { actor: 'client', from: ['SUBMITTED'], to: 'UNDER_ASSESSMENT' },
  confirm: { actor: 'client', from: ['UNDER_ASSESSMENT'], to: 'AWAITING_ASSIGNMENT' },
  assign: { actor: 'lawyer', from: ['AWAITING_ASSIGNMENT'], to: 'ASSIGNED' },
  start: { actor: 'lawyer', from: ['ASSIGNED'], to: 'IN_PROGRESS' },
  hold: { actor: 'lawyer', from: ['IN_PROGRESS'], to: 'ON_HOLD' },
  resume: { actor: 'lawyer', from: ['ON_HOLD'], to: 'IN_PROGRESS' },
  resolve: { actor: 'lawyer', from: ['IN_PROGRESS'], to: 'RESOLVED' },
  close: { actor: 'client', from: ['RESOLVED'], to: 'CLOSED' },
  reopen: { actor: 'admin', from: ['CLOSED', 'RESOLVED'], to: 'IN_PROGRESS' },
  reassign: { actor: 'admin', from: ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'], to: 'AWAITING_ASSIGNMENT' },
  cancel: { actor: 'client', from: ['DRAFT', 'SUBMITTED', 'UNDER_ASSESSMENT', 'AWAITING_ASSIGNMENT'], to: 'CANCELLED' },
};

async function lockCase(tx, caseId) {
  await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${caseId} FOR UPDATE`;
  const record = await tx.case.findUnique({ where: { id: caseId } });
  if (!record) fail(404, 'Case not found.');
  return record;
}

function relationship(record, user) {
  if (user.id === record.userId) return 'client';
  if (user.id === record.lawyerId && user.role === 'LAWYER') return 'lawyer';
  if (user.role === 'ADMIN') return 'admin';
  return null;
}

function availableActions(record, user) {
  return Object.entries(transitions).filter(([action, rule]) => action !== 'assign' &&
    relationship(record, user) === rule.actor && rule.from.includes(record.status) &&
    (action !== 'reopen' || record.lawyerId)).map(([action]) => action);
}

async function transition(tx, record, user, action, options = {}) {
  const rule = Object.hasOwn(transitions, action) && transitions[action];
  const actor = action === 'assign' && options.lawyerId === user.id && user.role === 'LAWYER' ? 'lawyer' : relationship(record, user);
  if (!rule || rule.actor !== actor || !rule.from.includes(record.status) ||
      (action === 'reopen' && !record.lawyerId)) fail(409, 'This transition is unavailable.');
  const reason = text(options.reason, 2000, ['resolve', 'hold', 'reopen', 'reassign', 'cancel'].includes(action));

  const data = { status: rule.to };
  if (action === 'assess') {
    const assessment = assess(record);
    data.category = assessment.category;
    data.urgency = assessment.urgency;
  }
  if (action === 'confirm') {
    data.category = category(options.category);
    if (data.category === OTHER) {
      const details = String(record.details ?? '').replace(/^Area of law: [^\n]*\n*/, '');
      data.details = AREA_PREFIX + otherArea(options.categoryOther) + (details ? '\n\n' + details : '');
    }
  }
  if (action === 'assign') data.lawyerId = options.lawyerId;
  if (action === 'reassign') {
    if (record.lawyerId && !(await tx.caseRequest.findFirst({ where: { caseId: record.id, lawyerId: record.lawyerId, status: 'ACCEPTED' } }))) {
      await tx.caseRequest.create({ data: { caseId: record.id, lawyerId: record.lawyerId, status: 'ACCEPTED', reason: 'Preserved prior assignment' } });
    }
    data.lawyerId = null;
  }
  if (action === 'cancel') {
    await tx.caseRequest.updateMany({ where: { caseId: record.id, status: 'PENDING' }, data: { status: 'WITHDRAWN', reason } });
  }
  if (action === 'resolve') {
    await tx.caseUpdate.create({ data: { caseId: record.id, authorId: user.id, kind: 'RESOLUTION', body: reason } });
  }
  if (['resolve', 'close', 'cancel', 'reassign'].includes(action)) {
    await tx.callRecord.updateMany({
      where: { conversation: { caseId: record.id }, status: { in: ['RINGING', 'CONNECTED'] } },
      data: { status: 'ENDED', endedAt: new Date() },
    });
  }
  const updated = await tx.case.update({ where: { id: record.id }, data });
  await tx.caseHistory.create({ data: {
    caseId: record.id, actorId: user.id, event: action, fromStatus: record.status, toStatus: rule.to, reason: action === 'resolve' ? 'Resolution summary recorded' :
      reason || (action === 'confirm' ? `Client confirmed ${data.category.toLowerCase()} category` : `Case ${rule.to.toLowerCase().replaceAll('_', ' ')}`),
  } });
  return updated;
}

const normalize = (value) => value.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const filler = new Set(['law', 'laws', 'legal', 'and', 'the', 'for', 'case', 'cases', 'matter', 'matters', 'other']);
const keyWords = (value) => normalize(value || '').split(' ').filter((word) => word.length > 2 && !filler.has(word));
// True when the lawyer's specialization mentions a word from the client's own area of law.
function sharesWord(specialization, area) {
  const words = new Set(keyWords(specialization));
  return keyWords(area).some((word) => words.has(word));
}
const activeStatuses = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];
const eligible = {
  role: 'LAWYER', isVerified: true, emailVerifiedAt: { not: null }, strikes: { lt: 3 },
  lawyerProfile: { is: { available: true, suspendedAt: null, licenseNumber: { not: "" }, qualifications: { not: "" }, jurisdiction: { not: "" } } },
};
const publicProfile = {
  specialization: true, experience: true, location: true, jurisdiction: true,
  qualifications: true, biography: true, profileImage: true, available: true,
};

async function rank(record, db = prisma, weights = { specialization: 40, experience: 15, jurisdiction: 25, location: 5, workload: 15 }) {
  const lawyers = await db.user.findMany({
    where: eligible,
    select: { id: true, name: true, lawyerProfile: { select: publicProfile }, _count: {
      select: { lawyerCases: { where: { status: { in: activeStatuses } } } },
    } },
  });
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  return lawyers.filter(({ lawyerProfile }) => !record.jurisdiction || normalize(lawyerProfile.jurisdiction) === normalize(record.jurisdiction))
    .map(({ id, name, lawyerProfile: profile, _count }) => {
      const workload = _count.lawyerCases;
      const specialization = !!record.category && (record.category === OTHER
        ? sharesWord(profile.specialization, areaOfLaw(record.details))
        : normalize(profile.specialization).includes(normalize(record.category)));
      const jurisdiction = !!record.jurisdiction && normalize(profile.jurisdiction) === normalize(record.jurisdiction);
      const location = !!record.location && normalize(profile.location) === normalize(record.location);
      const score = Math.round(100 * (
        weights.specialization * Number(specialization) + weights.experience * Math.min(profile.experience / 20, 1) +
        weights.jurisdiction * Number(jurisdiction) + weights.location * Number(location) + weights.workload / (workload + 1)
      ) / total);
      const reasons = [`${profile.experience} years of experience`, `${workload} active cases`];
      if (specialization) reasons.unshift('Specialization matches the case category');
      if (jurisdiction) reasons.push('Practices in the case jurisdiction');
      if (location) reasons.push('Located in the case city');
      return { id, name, profile, score, workload, reasons };
    }).sort((a, b) => b.score - a.score || a.id - b.id);
}

async function findPossibleConflict(tx, record, lawyerId) {
  const names = new Set(record.opposingParties.map(normalize).filter(Boolean));
  if (!names.size) return false;
  const engagements = await tx.case.findMany({
    where: { id: { not: record.id }, OR: [{ lawyerId }, { requests: { some: { lawyerId, status: 'ACCEPTED' } } }] },
    select: { opposingParties: true, user: { select: { name: true } } },
  });
  return engagements.some((entry) => [entry.user.name, ...entry.opposingParties].some((name) => names.has(normalize(name))));
}

module.exports = { WorkflowError, fail, id, text, date, draftFields, lockCase, relationship, availableActions, transition, rank, findPossibleConflict, eligible, activeStatuses };
