import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateTaskDto, user: AuthenticatedUser) {
    return this.prisma.task.create({
      data: { ...dto, ownerId: user.sub },
    });
  }

  list(user: AuthenticatedUser) {
    return this.prisma.task.findMany({
      where: user.role === Role.ADMIN ? {} : { ownerId: user.sub },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(id: string, user: AuthenticatedUser) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    this.assertOwner(task, user);
    return task;
  }

  async update(id: string, dto: UpdateTaskDto, user: AuthenticatedUser) {
    await this.getById(id, user);
    return this.prisma.task.update({ where: { id }, data: dto });
  }

  async remove(id: string, user: AuthenticatedUser) {
    await this.getById(id, user);
    await this.prisma.task.delete({ where: { id } });
    return { deleted: true };
  }

  private assertOwner(task: { ownerId: string }, user: AuthenticatedUser): void {
    if (user.role !== Role.ADMIN && task.ownerId !== user.sub) {
      throw new ForbiddenException('You do not have access to this task');
    }
  }
}
