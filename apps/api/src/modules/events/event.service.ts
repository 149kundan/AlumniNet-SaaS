import mongoose from 'mongoose';
import type {
  CreateEventInput,
  InstitutionEventDto,
  RsvpEventInput,
  UserRole,
} from '@alumninet/shared';
import { AppError } from '../../core/errors/AppError.js';
import { auditService } from '../../core/services/audit.service.js';
import { UserModel } from '../users/user.model.js';
import { EventRsvpModel, InstitutionEventModel } from './event.model.js';

export const eventService = {
  async createEvent(params: {
    tenantId: mongoose.Types.ObjectId;
    actorId: string;
    actorRole: UserRole;
    input: CreateEventInput;
  }): Promise<InstitutionEventDto> {
    const startsAt = new Date(params.input.startsAt);
    const endsAt = new Date(params.input.endsAt);

    if (endsAt <= startsAt) {
      throw AppError.badRequest('Event end time must be after the start time');
    }

    const event = await InstitutionEventModel.create({
      tenantId: params.tenantId,
      organizerId: new mongoose.Types.ObjectId(params.actorId),
      title: params.input.title,
      description: params.input.description,
      mode: params.input.mode,
      locationOrLink: params.input.locationOrLink,
      startsAt,
      endsAt,
      maxAttendees: params.input.maxAttendees ?? undefined,
    });

    const organizer = await UserModel.findById(params.actorId).lean();

    await auditService.record({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'EVENT_CREATED',
      targetType: 'InstitutionEvent',
      targetId: event._id.toString(),
      metadata: { title: event.title },
    });

    return {
      id: event._id.toString(),
      organizer: {
        id: params.actorId,
        fullName: organizer?.profile.fullName ?? 'Organizer',
        role: organizer?.role ?? params.actorRole,
      },
      title: event.title,
      description: event.description,
      mode: event.mode,
      locationOrLink: event.locationOrLink,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt.toISOString(),
      maxAttendees: event.maxAttendees,
      goingCount: 0,
      interestedCount: 0,
      myRsvpStatus: null,
      createdAt: event.createdAt.toISOString(),
    };
  },

  async listEvents(viewerId: string): Promise<InstitutionEventDto[]> {
    const events = await InstitutionEventModel.find({}).sort({ startsAt: 1 }).lean();
    if (events.length === 0) return [];

    const organizerIds = Array.from(new Set(events.map((e) => e.organizerId.toString()))).map(
      (id) => new mongoose.Types.ObjectId(id),
    );
    const eventIds = events.map((e) => e._id);

    const [organizers, myRsvps] = await Promise.all([
      UserModel.find({ _id: { $in: organizerIds } }).lean(),
      EventRsvpModel.find({
        eventId: { $in: eventIds },
        userId: new mongoose.Types.ObjectId(viewerId),
      }).lean(),
    ]);

    const orgMap = new Map(organizers.map((u) => [u._id.toString(), u]));
    const rsvpMap = new Map(myRsvps.map((r) => [r.eventId.toString(), r.status]));

    return events.map((e) => {
      const org = orgMap.get(e.organizerId.toString());
      return {
        id: e._id.toString(),
        organizer: {
          id: e.organizerId.toString(),
          fullName: org?.profile.fullName ?? 'Organizer',
          role: org?.role ?? 'ALUMNI',
        },
        title: e.title,
        description: e.description,
        mode: e.mode,
        locationOrLink: e.locationOrLink,
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt.toISOString(),
        maxAttendees: e.maxAttendees,
        goingCount: e.goingCount,
        interestedCount: e.interestedCount,
        myRsvpStatus: rsvpMap.get(e._id.toString()) ?? null,
        createdAt: e.createdAt.toISOString(),
      };
    });
  },

  async setRsvp(params: {
    eventId: string;
    userId: string;
    input: RsvpEventInput;
  }): Promise<{ goingCount: number; interestedCount: number; myRsvpStatus: 'GOING' | 'INTERESTED' | null }> {
    const event = await InstitutionEventModel.findById(params.eventId);
    if (!event) {
      throw AppError.notFound('Event not found');
    }

    const userObjId = new mongoose.Types.ObjectId(params.userId);
    const existing = await EventRsvpModel.findOne({ eventId: event._id, userId: userObjId });

    if (params.input.status === 'CANCELLED') {
      if (existing) {
        if (existing.status === 'GOING') event.goingCount = Math.max(0, event.goingCount - 1);
        if (existing.status === 'INTERESTED') {
          event.interestedCount = Math.max(0, event.interestedCount - 1);
        }
        await existing.deleteOne();
        await event.save();
      }
      return {
        goingCount: event.goingCount,
        interestedCount: event.interestedCount,
        myRsvpStatus: null,
      };
    }

    if (
      params.input.status === 'GOING' &&
      existing?.status !== 'GOING' &&
      event.maxAttendees !== undefined &&
      event.goingCount >= event.maxAttendees
    ) {
      throw AppError.badRequest('This event has reached maximum attendee capacity');
    }

    if (!existing) {
      await EventRsvpModel.create({
        tenantId: event.tenantId,
        eventId: event._id,
        userId: userObjId,
        status: params.input.status,
      });
      if (params.input.status === 'GOING') event.goingCount += 1;
      else event.interestedCount += 1;
    } else if (existing.status !== params.input.status) {
      if (existing.status === 'GOING') event.goingCount = Math.max(0, event.goingCount - 1);
      if (existing.status === 'INTERESTED') {
        event.interestedCount = Math.max(0, event.interestedCount - 1);
      }
      existing.status = params.input.status;
      await existing.save();

      if (params.input.status === 'GOING') event.goingCount += 1;
      else event.interestedCount += 1;
    }

    await event.save();

    return {
      goingCount: event.goingCount,
      interestedCount: event.interestedCount,
      myRsvpStatus: params.input.status,
    };
  },
};