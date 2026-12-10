import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { getRequestOrigin } from '../core/request-origin.js';
import { EventsService } from './events.service.js';

@Controller('api/admin/v1/events')
@UseGuards(AdminGuard)
export class AdminEventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  @RequirePermissions('events:read')
  list(@Req() req: Request) {
    return this.events.listAdmin(getRequestOrigin(req));
  }

  @Post()
  @RequirePermissions('events:write')
  create(@Req() req: Request, @Body() body: unknown) {
    return this.events.create(body, getRequestOrigin(req));
  }

  @Patch(':id')
  @RequirePermissions('events:write')
  update(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    return this.events.update(id, body, getRequestOrigin(req));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('events:write')
  async delete(@Param('id') id: string): Promise<void> {
    await this.events.delete(id);
  }

  @Get(':id/attendees')
  @RequirePermissions('events:read')
  getAttendees(@Param('id') id: string) {
    return this.events.getAttendees(id);
  }
}

