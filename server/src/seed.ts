import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding HydroAutoCA users...\n");

  // Create the organization
  const org = await prisma.organization.upsert({
    where: { slug: "hydroautoca" },
    update: { name: "HydroAutoCA" },
    create: { name: "HydroAutoCA", slug: "hydroautoca" },
  });
  console.log(`Organization: ${org.name} (${org.id})`);

  // Admin user: rtoony-admin
  const adminHash = await bcrypt.hash("hydro2026", 10);
  const admin = await prisma.user.upsert({
    where: { email: "admin@hydroautoca.local" },
    update: { name: "rtoony-admin", passwordHash: adminHash },
    create: {
      email: "admin@hydroautoca.local",
      name: "rtoony-admin",
      passwordHash: adminHash,
      organizationId: org.id,
    },
  });
  await prisma.organizationMembership.upsert({
    where: { organizationId_userId: { organizationId: org.id, userId: admin.id } },
    update: { role: "ADMIN" },
    create: { organizationId: org.id, userId: admin.id, role: "ADMIN", isDefault: true },
  });
  console.log(`Admin:  rtoony-admin / hydro2026  (${admin.email})`);

  // Client user: Brian
  const brianHash = await bcrypt.hash("brian2026", 10);
  const brian = await prisma.user.upsert({
    where: { email: "brianhasik@hotmail.com" },
    update: { name: "brian", passwordHash: brianHash },
    create: {
      email: "brianhasik@hotmail.com",
      name: "brian",
      passwordHash: brianHash,
      organizationId: org.id,
    },
  });
  await prisma.organizationMembership.upsert({
    where: { organizationId_userId: { organizationId: org.id, userId: brian.id } },
    update: { role: "EDITOR" },
    create: { organizationId: org.id, userId: brian.id, role: "EDITOR", isDefault: true },
  });
  console.log(`Client: brian / brian2026  (${brian.email})`);

  console.log("\nDone.");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
