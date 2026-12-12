import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  studentId: text('student_id'),
  department: text('department').notNull().default('General'),
  phone: text('phone').notNull().default(''),
  role: text('role').notNull().default('student'), // 'student' | 'staff' | 'admin'
  preferredLang: text('preferred_lang').notNull().default('en'), // 'en' | 'ta'
  recoveryPoints: integer('recovery_points').notNull().default(0),
  badges: jsonb('badges').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_auth_sessions_user').on(table.userId)],
);

export const items = pgTable(
  'items',
  {
    id: serial('id').primaryKey(),
    reporterId: integer('reporter_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reportType: text('report_type').notNull(), // 'lost' | 'found'
    title: text('title').notNull(),
    category: text('category').notNull(),
    color: text('color').notNull(),
    brand: text('brand').notNull().default(''),
    location: text('location').notNull(),
    eventDate: text('event_date').notNull(), // YYYY-MM-DD
    description: text('description').notNull(),
    identifyingFeatures: text('identifying_features').notNull().default(''),
    status: text('status').notNull().default('Reported'),
    publicImageUrl: text('public_image_url').notNull().default(''),
    originalImageUrl: text('original_image_url').notNull().default(''),
    hasPrivacyMask: boolean('has_privacy_mask').notNull().default(false),
    reportedViaVoice: boolean('reported_via_voice').notNull().default(false),
    language: text('language').notNull().default('en'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_items_report_type').on(table.reportType),
    index('idx_items_category').on(table.category),
    index('idx_items_status').on(table.status),
    index('idx_items_event_date').on(table.eventDate),
  ],
);

export const itemFingerprints = pgTable('item_fingerprints', {
  id: serial('id').primaryKey(),
  itemId: integer('item_id')
    .references(() => items.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fingerprintCode: text('fingerprint_code').notNull().unique(),
  brand: text('brand').notNull().default(''),
  color: text('color').notNull(),
  stickers: text('stickers').notNull().default(''),
  patterns: text('patterns').notNull().default(''),
  uniqueMarks: text('unique_marks').notNull().default(''),
  qrTargetPath: text('qr_target_path').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface PrivacyMaskRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  mode: 'blur' | 'solid';
  label: string;
}

export const privacyMaskRecords = pgTable('privacy_mask_records', {
  id: serial('id').primaryKey(),
  itemId: integer('item_id')
    .references(() => items.id, { onDelete: 'cascade' })
    .notNull(),
  maskedByUserId: integer('masked_by_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  regions: jsonb('regions').$type<PrivacyMaskRegion[]>().notNull().default([]),
  protectedImageUrl: text('protected_image_url').notNull(),
  originalImageUrl: text('original_image_url').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const itemMatches = pgTable(
  'item_matches',
  {
    id: serial('id').primaryKey(),
    lostItemId: integer('lost_item_id')
      .references(() => items.id, { onDelete: 'cascade' })
      .notNull(),
    foundItemId: integer('found_item_id')
      .references(() => items.id, { onDelete: 'cascade' })
      .notNull(),
    confidenceScore: integer('confidence_score').notNull(),
    matchReasons: jsonb('match_reasons').$type<string[]>().notNull().default([]),
    status: text('status').notNull().default('active'), // 'active' | 'reviewed_valid' | 'flagged_suspicious' | 'dismissed'
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewNotes: text('review_notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_unique_lost_found_pair').on(table.lostItemId, table.foundItemId),
  ],
);

export const duplicateDetectionRecords = pgTable('duplicate_detection_records', {
  id: serial('id').primaryKey(),
  newItemId: integer('new_item_id').references(() => items.id, { onDelete: 'cascade' }),
  existingItemId: integer('existing_item_id')
    .references(() => items.id, { onDelete: 'cascade' })
    .notNull(),
  similarityScore: integer('similarity_score').notNull(),
  matchedAttributes: jsonb('matched_attributes').$type<string[]>().notNull().default([]),
  userProceeded: boolean('user_proceeded').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const approvedHandoverLocations = pgTable('approved_handover_locations', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  nameTa: text('name_ta').notNull(),
  building: text('building').notNull(),
  deskHours: text('desk_hours').notNull(),
  instructions: text('instructions').notNull(),
  securityLevel: text('security_level').notNull().default('Staff Supervised'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const claims = pgTable(
  'claims',
  {
    id: serial('id').primaryKey(),
    itemId: integer('item_id')
      .references(() => items.id, { onDelete: 'cascade' })
      .notNull(),
    claimantId: integer('claimant_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ownershipProof: text('ownership_proof').notNull(),
    identifyingDetails: text('identifying_details').notNull().default(''),
    status: text('status').notNull().default('Verification Pending'),
    staffReviewerId: integer('staff_reviewer_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    staffNotes: text('staff_notes').notNull().default(''),
    disputeReason: text('dispute_reason').notNull().default(''),
    handoverLocationId: integer('handover_location_id').references(
      () => approvedHandoverLocations.id,
      { onDelete: 'set null' },
    ),
    handoverCodeHash: text('handover_code_hash').notNull().default(''),
    handoverCodePreview: text('handover_code_preview').notNull().default(''),
    handoverCodeExpiresAt: timestamp('handover_code_expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_claims_item').on(table.itemId),
    index('idx_claims_claimant').on(table.claimantId),
  ],
);

export const handoverConfirmations = pgTable('handover_confirmations', {
  id: serial('id').primaryKey(),
  claimId: integer('claim_id')
    .references(() => claims.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  itemId: integer('item_id')
    .references(() => items.id, { onDelete: 'cascade' })
    .notNull(),
  ownerConfirmed: boolean('owner_confirmed').notNull().default(false),
  ownerConfirmedAt: timestamp('owner_confirmed_at'),
  staffOrFinderConfirmed: boolean('staff_or_finder_confirmed').notNull().default(false),
  staffOrFinderUserId: integer('staff_or_finder_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  staffOrFinderConfirmedAt: timestamp('staff_or_finder_confirmed_at'),
  codeValidatedAt: timestamp('code_validated_at'),
  handoverLocationId: integer('handover_location_id').references(
    () => approvedHandoverLocations.id,
    { onDelete: 'set null' },
  ),
  completedAt: timestamp('completed_at'),
});

export const recoveryHistory = pgTable(
  'recovery_history',
  {
    id: serial('id').primaryKey(),
    itemId: integer('item_id')
      .references(() => items.id, { onDelete: 'cascade' })
      .notNull(),
    claimId: integer('claim_id').references(() => claims.id, { onDelete: 'set null' }),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull(),
    note: text('note').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_recovery_history_item').on(table.itemId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    titleTa: text('title_ta').notNull(),
    message: text('message').notNull(),
    messageTa: text('message_ta').notNull(),
    type: text('type').notNull(), // 'match' | 'claim' | 'handover' | 'status' | 'system'
    relatedItemId: integer('related_item_id').references(() => items.id, {
      onDelete: 'set null',
    }),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user').on(table.userId)],
);

export const recoveryPoints = pgTable('recovery_points', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  points: integer('points').notNull(),
  reason: text('reason').notNull(),
  badgeAwarded: text('badge_awarded'),
  relatedItemId: integer('related_item_id').references(() => items.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const itemsRelations = relations(items, ({ one, many }) => ({
  reporter: one(users, { fields: [items.reporterId], references: [users.id] }),
  fingerprint: one(itemFingerprints, {
    fields: [items.id],
    references: [itemFingerprints.itemId],
  }),
  claims: many(claims),
  history: many(recoveryHistory),
}));
