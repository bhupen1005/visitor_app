import { PrismaClient, Role } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

const DEFAULT_PASSWORD = 'password123';

async function hash(password: string) {
  return argon2.hash(password, { type: argon2.argon2id });
}

async function upsertUser(input: {
  email: string;
  fullName: string;
  role: Role;
  phone?: string;
}) {
  const passwordHash = await hash(DEFAULT_PASSWORD);
  return prisma.user.upsert({
    where: { email: input.email },
    update: {
      fullName: input.fullName,
      role: input.role,
      phone: input.phone,
      isActive: true,
    },
    create: {
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      role: input.role,
      phone: input.phone,
    },
  });
}

async function main() {
  console.log('Seeding…');

  const admin = await upsertUser({
    email: 'admin@visitorapp.local',
    fullName: 'Default Admin',
    role: Role.ADMIN,
  });

  await Promise.all([
    upsertUser({ email: 'reception1@visitorapp.local', fullName: 'Reception One', role: Role.RECEPTION }),
    upsertUser({ email: 'reception2@visitorapp.local', fullName: 'Reception Two', role: Role.RECEPTION }),
  ]);

  await Promise.all([
    upsertUser({ email: 'asha@visitorapp.local',   fullName: 'Asha Patel',     role: Role.EMPLOYEE, phone: '+910000000001' }),
    upsertUser({ email: 'rohan@visitorapp.local',  fullName: 'Rohan Iyer',     role: Role.EMPLOYEE, phone: '+910000000002' }),
    upsertUser({ email: 'meera@visitorapp.local',  fullName: 'Meera Nair',     role: Role.EMPLOYEE, phone: '+910000000003' }),
    upsertUser({ email: 'vikram@visitorapp.local', fullName: 'Vikram Singh',   role: Role.EMPLOYEE, phone: '+910000000004' }),
    upsertUser({ email: 'priya@visitorapp.local',  fullName: 'Priya Krishnan', role: Role.EMPLOYEE, phone: '+910000000005' }),
  ]);

  console.log(`Done. Admin user: ${admin.email} (password: ${DEFAULT_PASSWORD})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
