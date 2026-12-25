import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('authentication and authorization guards', () => {
  it('permits public endpoints without a token', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard({} as JwtService, reflector);
    await expect(guard.canActivate(contextFor({ headers: {} }))).resolves.toBe(true);
  });

  it('rejects missing and malformed bearer tokens', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard({} as JwtService, reflector);
    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toThrow(
      'A valid bearer token is required',
    );
    await expect(
      guard.canActivate(contextFor({ headers: { authorization: 'Basic token' } })),
    ).rejects.toThrow('A valid bearer token is required');
  });

  it('attaches a verified principal and rejects invalid claims', async () => {
    const request = { headers: { authorization: 'Bearer good-token' } };
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const jwt = { verifyAsync: jest.fn().mockResolvedValue({
      sub: 'user-id',
      email: 'staff@example.test',
      role: Role.STAFF,
    }) };
    const guard = new JwtAuthGuard(jwt as unknown as JwtService, reflector);
    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request).toHaveProperty('user.sub', 'user-id');
    jwt.verifyAsync.mockResolvedValue({ sub: 'user-id', email: 'x', role: 'ROOT' });
    await expect(guard.canActivate(contextFor(request))).rejects.toThrow(
      'Invalid or expired access token',
    );
  });

  it('enforces declared roles while allowing routes without role metadata', () => {
    const reflector = { getAllAndOverride: jest.fn() };
    const guard = new RolesGuard(reflector as unknown as Reflector);
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN]);
    expect(
      guard.canActivate(contextFor({ user: { role: Role.STAFF } })),
    ).toBe(false);
    expect(
      guard.canActivate(contextFor({ user: { role: Role.ADMIN } })),
    ).toBe(true);
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(contextFor({}))).toBe(true);
  });
});
