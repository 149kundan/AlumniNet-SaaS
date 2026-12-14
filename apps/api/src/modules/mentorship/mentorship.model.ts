import mongoose, { Schema, type Document } from 'mongoose';
import { MENTORSHIP_STATUSES, type MentorshipStatus } from '@alumninet/shared';
import { tenantIsolationPlugin } from '../../core/plugins/tenantIsolationPlugin.js';


export interface MentorshipRequestDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  mentorId: mongoose.Types.ObjectId;
  menteeId: mongoose.Types.ObjectId;
  topic: string;
  goals: string;
  message?: string;
  status: MentorshipStatus;
  mentorResponseNote?: string;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const mentorshipRequestSchema = new Schema<MentorshipRequestDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    mentorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    menteeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    topic: { type: String, required: true, trim: true, maxlength: 80 },
    goals: { type: String, required: true, trim: true, maxlength: 1000 },
    message: { type: String, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: Object.values(MENTORSHIP_STATUSES),
      default: MENTORSHIP_STATUSES.PENDING,
      required: true,
    },
    mentorResponseNote: { type: String, trim: true, maxlength: 600 },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

mentorshipRequestSchema.index({ tenantId: 1, mentorId: 1, status: 1 });
mentorshipRequestSchema.index({ tenantId: 1, menteeId: 1, status: 1 });

mentorshipRequestSchema.plugin(tenantIsolationPlugin);

export const MentorshipRequestModel = mongoose.model<MentorshipRequestDocument>(
  'MentorshipRequest',
  mentorshipRequestSchema,
);