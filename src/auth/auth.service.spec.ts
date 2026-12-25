import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const prisma = {
    user: {
      create: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  const jwt = { signAsync: jest.fn() };
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
    );
  });

  it('hashes registration passwords and never accepts a caller-selected role', async () => {
    prisma.user.create.mockImplementation(async ({ data }) => ({
      id: 'user-id',
      email: data.email,
      role: 'STAFF',
      createdAt: new Date(),
    }));

    await service.register({
      email: 'Staff@Example.test',
      password: 'Strong-password-123!',
    });

    const [{ data }] = prisma.user.create.mock.calls[0];
    expect(data.email).toBe('staff@example.test');
    expect(data.role).toBeUndefined();
    expect(await compare('Strong-password-123!', data.passwordHash)).toBe(true);
    expect(data.passwordHash).not.toBe('Strong-password-123!');
  });

  it('returns a conflict for a duplicate email', async () => {
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.register({ email: 'staff@example.test', password: 'Strong-password-123!' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('issues a bearer token after verifying the password', async () => {
    const passwordHash = await hash('Correct-password-123!', 4);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-id',
      email: 'staff@example.test',
      role: 'STAFF',
      passwordHash,
    });
    jwt.signAsync.mockResolvedValue('signed-jwt');

    const result = await service.login({
      email: 'Staff@Example.test',
      password: 'Correct-password-123!',
    });
    expect(result).toHaveProperty('accessToken', 'signed-jwt');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('rejects unknown accounts and incorrect passwords with the same response', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.login({ email: 'missing@example.test', password: 'Wrong-password-123!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-id',
      email: 'staff@example.test',
      role: 'STAFF',
      passwordHash: await hash('Correct-password-123!', 4),
    });
    await expect(
      service.login({ email: 'staff@example.test', password: 'Wrong-password-123!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
