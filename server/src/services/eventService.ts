import { prisma } from "../lib/prisma.js";

export async function discoverMonitoringEvents(projectId: string, organizationId: string) {
  // Verify project belongs to org
  const project = await prisma.project.findFirstOrThrow({
    where: { id: projectId, organizationId },
  });

  // Find all sample events for this project that don't have a monitoring event yet
  const sampleEvents = await prisma.sampleEvent.findMany({
    where: {
      well: {
        projectId,
      },
      monitoringEventId: null,
    },
    orderBy: {
      sampleDate: "asc",
    },
  });

  if (sampleEvents.length === 0) {
    return { created: 0 };
  }

  // Group by date (YYYY-MM-DD)
  const groups = new Map<string, typeof sampleEvents>();
  for (const event of sampleEvents) {
    const dateStr = event.sampleDate.toISOString().split("T")[0];
    if (!groups.has(dateStr)) {
      groups.set(dateStr, []);
    }
    groups.get(dateStr)!.push(event);
  }

  let createdCount = 0;

  for (const [dateStr, events] of groups.entries()) {
    const eventDate = new Date(dateStr);
    const name = `Monitoring Event ${dateStr}`;

    // Create the monitoring event
    const monitoringEvent = await prisma.monitoringEvent.create({
      data: {
        projectId,
        organizationId,
        name,
        eventDate,
      },
    });

    // Link sample events
    await prisma.sampleEvent.updateMany({
      where: {
        id: { in: events.map((e) => e.id) },
      },
      data: {
        monitoringEventId: monitoringEvent.id,
      },
    });

    createdCount++;
  }

  return { created: createdCount };
}

export async function listMonitoringEvents(projectId: string, organizationId: string) {
  return prisma.monitoringEvent.findMany({
    where: { projectId, organizationId },
    orderBy: { eventDate: "desc" },
    include: {
      _count: { select: { sampleEvents: true } },
    },
  });
}

export async function getMonitoringEvent(monitoringEventId: string, organizationId: string) {
  return prisma.monitoringEvent.findFirstOrThrow({
    where: { id: monitoringEventId, organizationId },
    include: {
      sampleEvents: {
        include: {
          well: true,
        },
      },
    },
  });
}

export async function deleteMonitoringEvent(monitoringEventId: string, organizationId: string) {
  // Check existence and org
  await prisma.monitoringEvent.findFirstOrThrow({
    where: { id: monitoringEventId, organizationId },
  });

  return prisma.monitoringEvent.delete({
    where: { id: monitoringEventId },
  });
}
