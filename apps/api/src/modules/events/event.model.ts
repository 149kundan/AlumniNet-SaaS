import mongoose, { Schema, type Document } from 'mongoose';
import { EVENT_MODES, type EventMode } from '@alumninet/shared';
import { tenantIsolationPlugin } from '../../core/plugins/tenantIsolationPlugin.js';


export interface InstitutionEventDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  organizerId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  mode: EventMode;
  locationOrLink: string;
  startsAt: Date;
  endsAt: Date;
  maxAttendees?: number;
  goingCount: number;
  interestedCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const institutionEventSchema = new Schema<InstitutionEventDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    organizerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    mode: { type: String, enum: Object.values(EVENT_MODES), required: true },
    locationOrLink: { type: String, required: true, trim: true, maxlength: 300 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    maxAttendees: { type: Number, min: 1 },
    goingCount: { type: Number, default: 0, min: 0 },
    interestedCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

institutionEventSchema.index({ tenantId: 1, startsAt: 1 });
institutionEventSchema.plugin(tenantIsolationPlugin);

export const InstitutionEventModel = mongoose.model<InstitutionEventDocument>(
  'InstitutionEvent',
  institutionEventSchema,
);

export interface EventRsvpDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  status: 'GOING' | 'INTERESTED';
  createdAt: Date;
  updatedAt: Date;
}

const eventRsvpSchema = new Schema<EventRsvpDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'InstitutionEvent', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['GOING', 'INTERESTED'], required: true },
  },
  { timestamps: true },
);

eventRsvpSchema.index({ tenantId: 1, eventId: 1, userId: 1 }, { unique: true });
eventRsvpSchema.plugin(tenantIsolationPlugin);

export const EventRsvpModel = mongoose.model<EventRsvpDocument>('EventRsvp', eventRsvpSchema);