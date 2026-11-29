const express = require('express');
const { Prisma } = require('@prisma/client');
const prisma = require('../db');
const { requireUser } = require('../middleware/auth');

const router = express.Router();
const active = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];
const pending = ['SUBMITTED', 'UNDER_ASSESSMENT', 'AWAITING_ASSIGNMENT'];

router.get('/', requireUser, async (req, res, next) => {
  try {
    const { id, role } = req.user;
    const days = [30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 90;
    const since = new Date(Date.now() - days * 86400000);
    const scope = role === 'ADMIN' ? {} : role === 'LAWYER' ? { lawyerId: id } : { userId: id };
    const where = { ...scope, createdAt: { gte: since } };
    const ownership = role === 'ADMIN' ? Prisma.empty : role === 'LAWYER' ? Prisma.sql`AND "lawyerId" = ${id}` : Prisma.sql`AND "userId" = ${id}`;
    const [byStatus, byCategory, activity] = await Promise.all([
      prisma.case.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.case.groupBy({ by: ['category'], where, _count: { _all: true } }),
      prisma.$queryRaw`SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS label, count(*)::int AS value
        FROM "Case" WHERE "createdAt" >= ${since} ${ownership} GROUP BY 1 ORDER BY 1`,
    ]);
    const counts = Object.fromEntries(byStatus.map((item) => [item.status, item._count._all]));
    const metrics = { totalCases: Object.values(counts).reduce((a, b) => a + b, 0),
      pendingCases: pending.reduce((sum, state) => sum + (counts[state] || 0), 0),
      activeCases: active.reduce((sum, state) => sum + (counts[state] || 0), 0),
      resolvedCases: counts.RESOLVED || 0, closedCases: counts.CLOSED || 0,
    };
    const tables = {};

    if (role === 'ADMIN') {
      const [users, reviews, conflicts, registrations] = await Promise.all([
        prisma.user.groupBy({ by: ['role'], where: { role: { in: ['USER', 'LAWYER'] } }, _count: { _all: true } }),
        prisma.user.groupBy({ by: ['isVerified', 'verificationRejectedAt'], where: { role: 'LAWYER' }, _count: { _all: true } }),
        prisma.conflictScreening.groupBy({ by: ['result'], where: { checkedAt: { gte: since } }, _count: { _all: true } }),
        prisma.$queryRaw`SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS label, count(*)::int AS value
          FROM "User" WHERE "createdAt" >= ${since} AND role IN ('USER','LAWYER') GROUP BY 1 ORDER BY 1`,
      ]);
      metrics.registeredClients = users.find((item) => item.role === 'USER')?._count._all || 0;
      metrics.registeredLawyers = users.find((item) => item.role === 'LAWYER')?._count._all || 0;
      metrics.approvedLawyers = reviews.filter((item) => item.isVerified).reduce((sum, item) => sum + item._count._all, 0);
      metrics.awaitingReview = reviews.filter((item) => !item.isVerified && !item.verificationRejectedAt).reduce((sum, item) => sum + item._count._all, 0);
      metrics.rejectedOrSuspended = reviews.filter((item) => !item.isVerified && item.verificationRejectedAt).reduce((sum, item) => sum + item._count._all, 0);
      metrics.casesWithAssignments = await prisma.case.count({ where: { ...where, lawyerId: { not: null } } });
      tables.conflicts = conflicts.map((item) => ({ label: item.result, value: item._count._all }));
      tables.registrations = registrations;
    } else {
      [tables.upcoming, tables.recent] = await Promise.all([
        prisma.caseMilestone.findMany({ where: { dueAt: { gte: new Date() }, completedAt: null,
          kind: { in: ['HEARING', 'DEADLINE'] }, case: { ...scope, status: { notIn: ['CLOSED', 'CANCELLED', 'RESOLVED'] } } },
        orderBy: { dueAt: 'asc' }, take: 15, select: { id: true, kind: true, title: true, dueAt: true, caseId: true } }),
        prisma.caseHistory.findMany({ where: { case: scope, createdAt: { gte: since } }, orderBy: { id: 'desc' }, take: 15,
          select: { id: true, caseId: true, createdAt: true, toStatus: true } }),
      ]);
      tables.progress = await prisma.case.findMany({ where, orderBy: { id: 'desc' }, take: 15,
        select: { id: true, title: true, status: true } });
      if (role === 'LAWYER') {
        const [requests, durations, workload] = await Promise.all([
          prisma.caseRequest.groupBy({ by: ['status'], where: { lawyerId: id, createdAt: { gte: since } }, _count: { _all: true } }),
          prisma.$queryRaw`SELECT AVG(EXTRACT(EPOCH FROM (completed.at - started.at))/86400)::float AS value
            FROM "Case" c
            JOIN LATERAL (SELECT MIN("createdAt") at FROM "CaseHistory" WHERE "caseId" = c.id AND "toStatus" = 'ASSIGNED' AND "actorId" = ${id}) started ON started.at IS NOT NULL
            JOIN LATERAL (SELECT MIN("createdAt") at FROM "CaseHistory" WHERE "caseId" = c.id AND "toStatus" = 'RESOLVED' AND "actorId" = ${id} AND "createdAt" >= started.at) completed ON completed.at >= ${since}
            WHERE c."lawyerId" = ${id}`,
          prisma.case.count({ where: { ...scope, status: { in: active } } }),
        ]);
        metrics.currentWorkload = workload;
        metrics.completedCases = metrics.resolvedCases + metrics.closedCases;
        metrics.averageResolutionDays = durations[0]?.value == null ? null : Math.round(durations[0].value * 10) / 10;
        for (const status of ['PENDING', 'ACCEPTED', 'DECLINED']) {
          metrics[status.toLowerCase() + 'Requests'] = requests.find((item) => item.status === status)?._count._all || 0;
        }
      }
    }
    res.json({ days, metrics, tables, activity,
      categories: byCategory.map((item) => ({ label: item.category || 'Uncategorized', value: item._count._all })),
      statuses: byStatus.map((item) => ({ label: item.status, value: item._count._all })),
    });
  } catch (error) { next(error); }
});
module.exports = router;
