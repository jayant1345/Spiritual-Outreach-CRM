// One-time / idempotent: move stored stages onto the member lifecycle
//   New Contact -> Pipeline (called) -> Member (attended); Well Wisher / Inactive are manual.
// Safe to run on every deploy: it only rewrites legacy names and promotes forward.
const { PrismaClient } = require('@prisma/client');

const LEGACY = {
  'New Person': 'New Contact',
  'New Member': 'New Contact',
  'New Seeker': 'New Contact',
  Contacted: 'Pipeline',
  Interested: 'Pipeline',
  Invited: 'Pipeline',
  Confirmed: 'Pipeline',
  Registered: 'Pipeline',
  'Follow-up Required': 'Pipeline',
  'Not Interested': 'Pipeline',
  Attended: 'Member',
  Regular: 'Member',
  Connected: 'Member',
  'Relationship Follow-up': 'Member',
  'On Hold / Inactive': 'Inactive',
};

async function main() {
  const prisma = new PrismaClient();
  try {
    let renamed = 0;
    for (const [from, to] of Object.entries(LEGACY)) {
      const r = await prisma.person.updateMany({ where: { stage: from }, data: { stage: to } });
      renamed += r.count;
    }
    // Anyone with a PRESENT attendance is a Member
    const members = await prisma.person.updateMany({
      where: { stage: { in: ['New Contact', 'Pipeline'] }, sessionAttendances: { some: { status: 'PRESENT' } } },
      data: { stage: 'Member' },
    });
    // Anyone who has been called is at least Pipeline
    const pipeline = await prisma.person.updateMany({
      where: { stage: 'New Contact', callLogs: { some: {} } },
      data: { stage: 'Pipeline' },
    });
    // Unknown values fall back to New Contact
    const unknown = await prisma.person.updateMany({
      where: { stage: { notIn: ['New Contact', 'Pipeline', 'Member', 'Well Wisher', 'Inactive'] } },
      data: { stage: 'New Contact' },
    });
    console.log(
      `✅ Stage lifecycle sync: ${renamed} renamed, ${members.count} -> Member, ${pipeline.count} -> Pipeline, ${unknown.count} unknown -> New Contact`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.warn('⚠️ Stage lifecycle sync skipped:', err.message);
});
