import { randomUUID } from 'node:crypto';
import { hash } from 'bcryptjs';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

export const createdUserIds: string[] = [];

export async function createTestUser(
  prisma: PrismaService,
  role: Role = Role.STAFF,
) {
  const password = 'Factory-Password-123!';
  const email = `test-${randomUUID()}@example.test`;
  const user = await prisma.user.create({
    data: { email, passwordHash: await hash(password, 4), role },
  });
  createdUserIds.push(user.id);
  return { user, password };
}

export function taskInput(
  values: Partial<Pick<Prisma.TaskCreateInput, 'title' | 'description' | 'completed'>> = {},
) {
  return {
    title: values.title ?? `Task ${randomUUID()}`,
    description: values.description ?? 'Integration test task',
    completed: values.completed ?? false,
  };
}
