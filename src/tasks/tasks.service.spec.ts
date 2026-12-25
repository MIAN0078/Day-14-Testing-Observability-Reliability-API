import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role, Task } from '@prisma/client';
import { AuthenticatedUser } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  const prisma = {
    task: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
  const staff: AuthenticatedUser = {
    sub: 'staff-id',
    email: 'staff@example.test',
    role: Role.STAFF,
  };
  let service: TasksService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TasksService(prisma as unknown as PrismaService);
  });

  it('creates tasks owned by the authenticated user', async () => {
    prisma.task.create.mockResolvedValue({ id: 'task-id', ownerId: staff.sub });
    await service.create({ title: 'Mine' }, staff);
    expect(prisma.task.create.mock.calls[0][0].data.ownerId).toBe(staff.sub);
  });

  it('scopes staff task lists to their own records but lets admins list all', async () => {
    prisma.task.findMany.mockResolvedValue([]);
    await service.list(staff);
    expect(prisma.task.findMany.mock.calls[0][0].where).toEqual({ ownerId: staff.sub });
    await service.list({ ...staff, role: Role.ADMIN });
    expect(prisma.task.findMany.mock.calls[1][0].where).toEqual({});
  });

  it('prevents staff from reading another owner’s task', async () => {
    prisma.task.findUnique.mockResolvedValue({ id: 'task-id', ownerId: 'other-user' } as Task);
    await expect(service.getById('task-id', staff)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows admins to read another owner’s task', async () => {
    prisma.task.findUnique.mockResolvedValue({ id: 'task-id', ownerId: 'other-user' });
    await expect(
      service.getById('task-id', { ...staff, role: Role.ADMIN }),
    ).resolves.toHaveProperty('id', 'task-id');
  });

  it('returns not found for missing tasks and does not update them', async () => {
    prisma.task.findUnique.mockResolvedValue(null);
    await expect(service.update('missing', { title: 'new title' }, staff)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.task.update).not.toHaveBeenCalled();
  });

  it('deletes an authorized task', async () => {
    prisma.task.findUnique.mockResolvedValue({ id: 'task-id', ownerId: staff.sub });
    prisma.task.delete.mockResolvedValue({});
    await expect(service.remove('task-id', staff)).resolves.toEqual({ deleted: true });
  });
});
