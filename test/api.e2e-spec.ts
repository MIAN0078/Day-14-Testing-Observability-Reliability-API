import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/app.setup';
import { StructuredLogger } from '../src/common/structured-logger';
import { PrismaService } from '../src/prisma/prisma.service';
import { assertDedicatedTestDatabase } from './database-safety';
import { createTestUser, createdUserIds, taskInput } from './factories';
import { validRegistration, validTask } from './fixtures';

describe('Day 14 API (PostgreSQL integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  const logger = new StructuredLogger();
  const createdTaskIds: string[] = [];

  beforeAll(async () => {
    assertDedicatedTestDatabase(
      process.env.TEST_DATABASE_URL,
      process.env.TEST_RUNNER_ORIGINAL_DATABASE_URL ?? process.env.DATABASE_URL,
    );
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.JWT_SECRET ??= 'integration-test-secret-not-for-production-123456';
    process.env.REDIS_URL ??= 'redis://localhost:56384';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApplication(app, logger);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    try {
      if (prisma) {
        await prisma.task.deleteMany({ where: { id: { in: createdTaskIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } finally {
      if (app) await app.close();
    }
  });

  it('registers safely, rejects invalid input, and prevents duplicate registrations', async () => {
    const email = `register-${randomUUID()}@example.test`;
    const payload = { ...validRegistration, email };
    const created = await request(app.getHttpServer())
      .post('/auth/register')
      .send(payload)
      .expect(201);
    expect(created.body).toMatchObject({ email, role: Role.STAFF });
    expect(created.body).not.toHaveProperty('passwordHash');
    const persisted = await prisma.user.findUnique({ where: { email } });
    expect(persisted?.passwordHash).not.toBe(payload.password);
    if (persisted) createdUserIds.push(persisted.id);

    await request(app.getHttpServer())
      .post('/auth/register')
      .send(payload)
      .expect(409);
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: `weak-${email}`, password: 'short' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ ...payload, role: Role.ADMIN })
      .expect(400);
  });

  it('authenticates valid credentials and rejects invalid credentials', async () => {
    const { user, password } = await createTestUser(prisma);
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password })
      .expect(201);
    expect(login.body).toMatchObject({
      tokenType: 'Bearer',
      user: { id: user.id, role: Role.STAFF },
    });
    expect(jwt.decode(login.body.accessToken)).toHaveProperty('exp');
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: 'invalid-password-123' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: `absent-${user.email}`, password })
      .expect(401);
  });

  it('requires a valid, unexpired bearer token on protected routes', async () => {
    await request(app.getHttpServer()).get('/tasks').expect(401);
    await request(app.getHttpServer())
      .get('/tasks')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);
    const expired = await jwt.signAsync(
      { sub: '00000000-0000-4000-8000-000000000001', email: 'expired@example.test', role: Role.STAFF },
      { expiresIn: -1 },
    );
    await request(app.getHttpServer())
      .get('/tasks')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
  });

  it('persists and performs task CRUD while preventing cross-user access', async () => {
    const owner = await createTestUser(prisma);
    const stranger = await createTestUser(prisma);
    const ownerToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: owner.user.email, password: owner.password })
        .expect(201)
    ).body.accessToken as string;
    const strangerToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: stranger.user.email, password: stranger.password })
        .expect(201)
    ).body.accessToken as string;

    const created = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(
        taskInput({
          ...validTask,
          title: 'Persisted task',
          description: 'PostgreSQL verifies this',
        }),
      )
      .expect(201);
    const taskId = created.body.id as string;
    createdTaskIds.push(taskId);
    expect(created.body.ownerId).toBe(owner.user.id);
    expect(await prisma.task.findUnique({ where: { id: taskId } })).toHaveProperty(
      'title',
      'Persisted task',
    );

    await request(app.getHttpServer())
      .get('/tasks')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200)
      .expect(({ body }) => expect(body.map((task: { id: string }) => task.id)).toContain(taskId));
    await request(app.getHttpServer())
      .get(`/tasks/${taskId}`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/tasks/${taskId}`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .send({ completed: true })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/tasks/${taskId}`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .expect(403);

    const updated = await request(app.getHttpServer())
      .patch(`/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ completed: true })
      .expect(200);
    expect(updated.body.completed).toBe(true);
    await request(app.getHttpServer())
      .delete(`/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(404);
  });

  it('allows admins cross-owner visibility and restricts user listing to admins', async () => {
    const staff = await createTestUser(prisma, Role.STAFF);
    const admin = await createTestUser(prisma, Role.ADMIN);
    const task = await prisma.task.create({
      data: { title: 'Admin-visible task', ownerId: staff.user.id },
    });
    createdTaskIds.push(task.id);
    const adminToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: admin.user.email, password: admin.password })
        .expect(201)
    ).body.accessToken as string;
    const staffToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: staff.user.email, password: staff.password })
        .expect(201)
    ).body.accessToken as string;

    await request(app.getHttpServer())
      .get(`/tasks/${task.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/users/${admin.user.id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });

  it('validates task payloads and returns consistent not-found errors', async () => {
    const { user, password } = await createTestUser(prisma);
    const token = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: user.email, password })
        .expect(201)
    ).body.accessToken as string;
    await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '', extra: 'unexpected' })
      .expect(400);
    const missing = await request(app.getHttpServer())
      .get('/tasks/00000000-0000-4000-8000-000000000002')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    expect(missing.body).toHaveProperty('requestId');
  });

  it('serves liveness, readiness, metrics, request IDs, and Swagger', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200);
    await request(app.getHttpServer()).get('/health').expect(200);
    await request(app.getHttpServer()).get('/health/ready').expect(200);
    const metrics = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(metrics.text).toContain('day14_http_requests_total');
    const requestId = await request(app.getHttpServer())
      .get('/health/live')
      .set('X-Request-ID', 'integration-id-42')
      .expect(200);
    expect(requestId.headers['x-request-id']).toBe('integration-id-42');
    const generated = await request(app.getHttpServer())
      .get('/health/live')
      .set('X-Request-ID', 'bad id')
      .expect(200);
    expect(generated.headers['x-request-id']).not.toBe('bad id');
    await request(app.getHttpServer()).get('/docs').expect(200);
  });
});
