import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AppError } from '../core/app-error.js';
import { getRequestOrigin } from '../core/request-origin.js';
import { EventsService } from './events.service.js';

@Controller('api/v1/events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  list(@Req() req: Request) {
    return this.events.listPublic(getRequestOrigin(req));
  }

  @Get('user/:idOrEmail/registrations')
  getUserRegistrations(@Req() req: Request, @Param('idOrEmail') idOrEmail: string) {
    if (!idOrEmail) {
      throw new AppError(400, 'User identifier is required.', 'INVALID_INPUT');
    }
    return this.events.getUserRegistrations(idOrEmail, getRequestOrigin(req));
  }

  @Get(':slug')
  get(@Req() req: Request, @Param('slug') slug: string) {
    if (!slug || slug.includes('/')) {
      throw new AppError(400, 'Event identifier is invalid.', 'INVALID_EVENT_ID');
    }
    return this.events.getPublic(slug, getRequestOrigin(req));
  }

  @Post(':id/register')
  async register(
    @Param('id') id: string,
    @Body()
    body: {
      name: string;
      email: string;
      phone?: string;
      graduationYear?: string;
      userId?: string;
    },
  ) {
    if (!body?.name?.trim() || !body?.email?.includes('@')) {
      throw new AppError(400, 'Name and valid email are required to register.', 'INVALID_INPUT');
    }
    return this.events.register(id, body);
  }
}

