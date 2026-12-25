import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const prisma = { user: { findMany: jest.fn(), findUnique: jest.fn() } };
  let service: UsersService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('lists only public user fields', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    await service.list();
    expect(prisma.user.findMany.mock.calls[0][0].select).not.toHaveProperty('passwordHash');
  });

  it('returns a user by ID without password data', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@example.test' });
    expect(await service.getById('u1')).toHaveProperty('email', 'a@example.test');
    expect(prisma.user.findUnique.mock.calls[0][0].select).not.toHaveProperty('passwordHash');
  });

  it('raises not found for a missing user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.getById('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
