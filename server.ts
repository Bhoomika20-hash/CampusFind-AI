import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import QRCode from 'qrcode';
import { and, desc, eq, gte, ilike, lte, ne, or, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  activityLogs,
  approvedHandoverLocations,
  authSessions,
  claims,
  handoverConfirmations,
  itemFingerprints,
  itemMatches,
  items,
  notifications,
  privacyMaskRecords,
  recoveryHistory,
  recoveryPoints,
  users,
  type PrivacyMaskRegion,
} from './src/db/schema.ts';
import {
  hashPassword,
  hashToken,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requireStaffOrAdmin,
  verifyPassword,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  detectPotentialDuplicates,
  recordDuplicateDetections,
  runSmartMatchingForItem,
} from './src/services/matchingEngine.ts';
import { handleAssistantMessage } from './src/services/assistantEngine.ts';
import { ensureSeedData } from './src/services/seedData.ts';

dotenv.config();

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '12mb' }));

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Serve uploaded images safely without directory listing
app.get('/uploads/:filename', (req: Request, res: Response) => {
  const rawName = path.basename(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, rawName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(403).json({ error: 'Forbidden path' });
    return;
  }
  if (!fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  res.sendFile(resolved);
});

function saveBase64ImageToUploads(dataUrl: string, prefix: string): string {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.startsWith('/src/assets/images/') || dataUrl.startsWith('/uploads/')) {
    return dataUrl;
  }
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Invalid image format. Only PNG, JPEG, and WebP images are permitted.');
  }
  const mime = match[1];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength > 6 * 1024 * 1024) {
    throw new Error('Image exceeds 6MB size limit.');
  }
  const filename = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const target = path.resolve(UPLOADS_DIR, filename);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload target path.');
  }
  fs.writeFileSync(target, buffer);
  return `/uploads/${filename}`;
}

function generateFingerprintCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CF-FP-${year}-${suffix}`;
}

function generateHandoverCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

async function awardPointsAndBadges(
  userId: number,
  points: number,
  reason: string,
  relatedItemId?: number,
) {
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const user = userRows[0];
  if (!user) return;

  const newTotal = user.recoveryPoints + points;
  const currentBadges = new Set<string>(user.badges || []);
  let newlyAwarded: string | null = null;

  if (newTotal >= 25 && !currentBadges.has('active_reporter')) {
    currentBadges.add('active_reporter');
    newlyAwarded = 'active_reporter';
  }
  if (reason.toLowerCase().includes('found') && !currentBadges.has('honest_finder')) {
    currentBadges.add('honest_finder');
    newlyAwarded = 'honest_finder';
  }
  if (reason.toLowerCase().includes('recovery') && !currentBadges.has('recovery_champion')) {
    currentBadges.add('recovery_champion');
    newlyAwarded = 'recovery_champion';
  }
  if (newTotal >= 150 && !currentBadges.has('campus_guardian')) {
    currentBadges.add('campus_guardian');
    newlyAwarded = 'campus_guardian';
  }

  await db
    .update(users)
    .set({
      recoveryPoints: newTotal,
      badges: Array.from(currentBadges),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  await db.insert(recoveryPoints).values({
    userId,
    points,
    reason,
    badgeAwarded: newlyAwarded,
    relatedItemId: relatedItemId ?? null,
  });
}

function sanitizePublicUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    studentId: u.studentId,
    department: u.department,
    phone: u.phone,
    role: u.role,
    preferredLang: u.preferredLang,
    recoveryPoints: u.recoveryPoints,
    badges: u.badges,
    createdAt: u.createdAt,
  };
}

function sanitizeItemForViewer(
  item: typeof items.$inferSelect,
  viewer?: typeof users.$inferSelect,
  fp?: typeof itemFingerprints.$inferSelect | null,
) {
  const isPrivileged =
    viewer &&
    (viewer.id === item.reporterId || viewer.role === 'staff' || viewer.role === 'admin');

  return {
    id: item.id,
    reporterId: item.reporterId,
    reportType: item.reportType,
    title: item.title,
    category: item.category,
    color: item.color,
    brand: item.brand,
    location: item.location,
    eventDate: item.eventDate,
    description: item.description,
    identifyingFeatures: isPrivileged ? item.identifyingFeatures : '',
    status: item.status,
    publicImageUrl: item.publicImageUrl,
    originalImageUrl: isPrivileged ? item.originalImageUrl : '',
    hasPrivacyMask: item.hasPrivacyMask,
    reportedViaVoice: item.reportedViaVoice,
    language: item.language,
    expiresAt: item.expiresAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    canViewSensitive: Boolean(isPrivileged),
    fingerprint: fp
      ? {
          fingerprintCode: fp.fingerprintCode,
          brand: fp.brand,
          color: fp.color,
          stickers: fp.stickers,
          patterns: fp.patterns,
          uniqueMarks: isPrivileged ? fp.uniqueMarks : 'Restricted to owner & verified staff',
          qrTargetPath: fp.qrTargetPath,
        }
      : null,
  };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'CampusFind' });
});

// Auth: Student/Staff Registration
app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const { email, password, fullName, studentId, department, phone, preferredLang, requestedRole } =
      req.body ?? {};

    if (!email || !password || !fullName) {
      res.status(400).json({ error: 'Full name, email, and password are required.' });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const adminRows = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).limit(1);
    let role = 'student';
    if (adminRows.length === 0 || cleanEmail === 'maheshbhoomika8@gmail.com') {
      role = 'admin';
    } else if (requestedRole === 'staff') {
      // Allow staff account registration for campus evaluation or require admin elevation
      role = 'staff';
    }

    const uid = `local_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        passwordHash: hashPassword(String(password)),
        fullName: String(fullName).trim(),
        studentId: studentId ? String(studentId).trim() : null,
        department: department ? String(department).trim() : 'General',
        phone: phone ? String(phone).trim() : '',
        role,
        preferredLang: preferredLang === 'ta' ? 'ta' : 'en',
        recoveryPoints: 15,
        badges: ['campus_member'],
      })
      .returning();

    const rawToken = `cfs_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 7 * 86400000);
    await db.insert(authSessions).values({
      tokenHash: hashToken(rawToken),
      userId: created.id,
      expiresAt,
    });

    await db.insert(notifications).values({
      userId: created.id,
      title: 'Welcome to CampusFind',
      titleTa: 'CampusFind தளத்திற்கு நல்வரவு',
      message: 'Your campus recovery account is active. You earned 15 starter recovery points.',
      messageTa: 'உங்கள் வளாக மீட்பு கணக்கு செயல்படுத்தப்பட்டது. 15 தொடக்க மீட்பு புள்ளிகள் பெற்றீர்கள்.',
      type: 'system',
    });

    res.status(201).json({ token: rawToken, user: sanitizePublicUser(created) });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// Auth: Email + Password Login
app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    const user = rows[0];
    if (!user || !user.passwordHash || !verifyPassword(String(password), user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const rawToken = `cfs_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 7 * 86400000);
    await db.insert(authSessions).values({
      tokenHash: hashToken(rawToken),
      userId: user.id,
      expiresAt,
    });

    res.json({ token: rawToken, user: sanitizePublicUser(user) });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

// Auth: Firebase Google Sign-In Sync
app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    res.json({ user: sanitizePublicUser(req.dbUser!) });
  } catch (error) {
    console.error('Firebase sync error:', error);
    res.status(500).json({ error: 'Failed to sync user profile.' });
  }
});

// Auth: Logout
app.post('/api/auth/logout', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (token.startsWith('cfs_')) {
        await db.delete(authSessions).where(eq(authSessions.tokenHash, hashToken(token)));
      }
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});

// Auth: Current User + Badge/Points History
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const unreadRows = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, req.dbUser!.id), eq(notifications.isRead, false)));

    const pointLog = await db
      .select()
      .from(recoveryPoints)
      .where(eq(recoveryPoints.userId, req.dbUser!.id))
      .orderBy(desc(recoveryPoints.createdAt))
      .limit(20);

    res.json({
      user: sanitizePublicUser(req.dbUser!),
      unreadNotifications: unreadRows.length,
      pointHistory: pointLog,
    });
  } catch (error) {
    console.error('Profile load error:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// Auth: Update Profile
app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { fullName, studentId, department, phone, preferredLang } = req.body ?? {};
    const [updated] = await db
      .update(users)
      .set({
        fullName: fullName ? String(fullName).trim() : req.dbUser!.fullName,
        studentId: studentId !== undefined ? String(studentId).trim() : req.dbUser!.studentId,
        department: department ? String(department).trim() : req.dbUser!.department,
        phone: phone !== undefined ? String(phone).trim() : req.dbUser!.phone,
        preferredLang: preferredLang === 'ta' ? 'ta' : preferredLang === 'en' ? 'en' : req.dbUser!.preferredLang,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    res.json({ user: sanitizePublicUser(updated) });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Browse & Filter Items
app.get('/api/items', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const { q, reportType, category, color, location, status, dateFrom, dateTo, mine } = req.query;

    const conditions = [];
    if (reportType && (reportType === 'lost' || reportType === 'found')) {
      conditions.push(eq(items.reportType, reportType));
    }
    if (category && category !== 'all') {
      conditions.push(eq(items.category, String(category)));
    }
    if (color && color !== 'all') {
      conditions.push(ilike(items.color, `%${String(color)}%`));
    }
    if (location && location !== 'all') {
      conditions.push(ilike(items.location, `%${String(location)}%`));
    }
    if (status && status !== 'all') {
      conditions.push(eq(items.status, String(status)));
    } else if (!mine) {
      conditions.push(ne(items.status, 'Archived'));
    }
    if (dateFrom) {
      conditions.push(gte(items.eventDate, String(dateFrom)));
    }
    if (dateTo) {
      conditions.push(lte(items.eventDate, String(dateTo)));
    }
    if (mine === 'true' && req.dbUser) {
      conditions.push(eq(items.reporterId, req.dbUser.id));
    }
    if (q) {
      const term = `%${String(q).trim()}%`;
      conditions.push(
        or(
          ilike(items.title, term),
          ilike(items.description, term),
          ilike(items.brand, term),
          ilike(items.location, term),
          ilike(items.color, term),
        ),
      );
    }

    const rows = await db
      .select()
      .from(items)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(items.createdAt))
      .limit(100);

    const fpRows = await db.select().from(itemFingerprints);
    const fpByItemId = new Map(fpRows.map((fp) => [fp.itemId, fp]));

    res.json({
      items: rows.map((row) => sanitizeItemForViewer(row, req.dbUser, fpByItemId.get(row.id))),
    });
  } catch (error) {
    console.error('Browse items error:', error);
    res.status(500).json({ error: 'Failed to load campus items.' });
  }
});

// Pre-submission Duplicate Check (Feature 9)
app.post('/api/items/check-duplicates', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { reportType, title, category, color, brand, location, eventDate, description } =
      req.body ?? {};
    if (!title || !category) {
      res.json({ duplicates: [] });
      return;
    }
    const duplicates = await detectPotentialDuplicates({
      reportType: reportType === 'found' ? 'found' : 'lost',
      title: String(title),
      category: String(category),
      color: String(color || ''),
      brand: String(brand || ''),
      location: String(location || ''),
      eventDate: String(eventDate || ''),
      description: String(description || ''),
    });
    res.json({ duplicates });
  } catch (error) {
    console.error('Duplicate check error:', error);
    res.status(500).json({ error: 'Failed to run duplicate check.' });
  }
});

// Create Lost or Found Item (with Fingerprint + QR, Privacy Shield, Duplicate Log, Smart Matching)
app.post('/api/items', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const {
      reportType,
      title,
      category,
      color,
      brand,
      location,
      eventDate,
      description,
      identifyingFeatures,
      stickers,
      patterns,
      uniqueMarks,
      publicImageDataUrl,
      originalImageDataUrl,
      privacyRegions,
      reportedViaVoice,
      language,
    } = req.body ?? {};

    if (!title || !category || !color || !location || !eventDate || !description) {
      res.status(400).json({ error: 'Please complete all required item details.' });
      return;
    }
    const cleanType = reportType === 'found' ? 'found' : 'lost';

    let publicImageUrl = '';
    let originalImageUrl = '';
    try {
      if (publicImageDataUrl) {
        publicImageUrl = saveBase64ImageToUploads(String(publicImageDataUrl), `${cleanType}_pub`);
      }
      if (originalImageDataUrl) {
        originalImageUrl = saveBase64ImageToUploads(String(originalImageDataUrl), `${cleanType}_orig`);
      } else {
        originalImageUrl = publicImageUrl;
      }
    } catch (imgErr) {
      res.status(400).json({ error: imgErr instanceof Error ? imgErr.message : 'Invalid image upload.' });
      return;
    }

    const duplicates = await detectPotentialDuplicates({
      reportType: cleanType,
      title: String(title),
      category: String(category),
      color: String(color),
      brand: String(brand || ''),
      location: String(location),
      eventDate: String(eventDate),
      description: String(description),
    });

    const expiresAt = new Date(Date.now() + 60 * 86400000);
    const hasMask = Array.isArray(privacyRegions) && privacyRegions.length > 0;

    const [created] = await db
      .insert(items)
      .values({
        reporterId: req.dbUser!.id,
        reportType: cleanType,
        title: String(title).trim(),
        category: String(category).trim(),
        color: String(color).trim(),
        brand: String(brand || '').trim(),
        location: String(location).trim(),
        eventDate: String(eventDate).trim(),
        description: String(description).trim(),
        identifyingFeatures: String(identifyingFeatures || '').trim(),
        status: 'Reported',
        publicImageUrl,
        originalImageUrl,
        hasPrivacyMask: hasMask,
        reportedViaVoice: Boolean(reportedViaVoice),
        language: language === 'ta' ? 'ta' : 'en',
        expiresAt,
      })
      .returning();

    const fpCode = generateFingerprintCode();
    const [fp] = await db
      .insert(itemFingerprints)
      .values({
        itemId: created.id,
        fingerprintCode: fpCode,
        brand: String(brand || '').trim(),
        color: String(color).trim(),
        stickers: String(stickers || '').trim(),
        patterns: String(patterns || '').trim(),
        uniqueMarks: String(uniqueMarks || identifyingFeatures || '').trim(),
        qrTargetPath: `/items/${created.id}?fp=${fpCode}`,
      })
      .returning();

    if (hasMask && publicImageUrl) {
      await db.insert(privacyMaskRecords).values({
        itemId: created.id,
        maskedByUserId: req.dbUser!.id,
        regions: privacyRegions as PrivacyMaskRegion[],
        protectedImageUrl: publicImageUrl,
        originalImageUrl: originalImageUrl || publicImageUrl,
      });
    }

    if (duplicates.length > 0) {
      await recordDuplicateDetections(created.id, duplicates);
    }

    await db.insert(recoveryHistory).values({
      itemId: created.id,
      actorUserId: req.dbUser!.id,
      status: 'Reported',
      note: `${cleanType === 'lost' ? 'Lost' : 'Found'} report submitted${reportedViaVoice ? ' via Voice Reporting' : ''}. Fingerprint ${fpCode} assigned.`,
    });

    const pts = cleanType === 'found' ? 25 : 10;
    await awardPointsAndBadges(
      req.dbUser!.id,
      pts,
      cleanType === 'found' ? `Registered found item: ${created.title}` : `Reported lost item: ${created.title}`,
      created.id,
    );

    const matchesCreated = await runSmartMatchingForItem(created);

    await db.insert(activityLogs).values({
      userId: req.dbUser!.id,
      action: `CREATE_${cleanType.toUpperCase()}_ITEM`,
      entityType: 'item',
      entityId: created.id,
      details: { fingerprintCode: fpCode, matchesCreated, hasMask },
    });

    const refreshed = await db.select().from(items).where(eq(items.id, created.id)).limit(1);

    res.status(201).json({
      item: sanitizeItemForViewer(refreshed[0] ?? created, req.dbUser, fp),
      matchesCreated,
      duplicatesLogged: duplicates.length,
    });
  } catch (error) {
    console.error('Create item error:', error);
    res.status(500).json({ error: 'Failed to save item report.' });
  }
});

// Item Details + QR Passport + Timeline + Smart Matches
app.get('/api/items/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }

    const rows = await db.select().from(items).where(eq(items.id, id)).limit(1);
    const item = rows[0];
    if (!item) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }

    const fpRows = await db.select().from(itemFingerprints).where(eq(itemFingerprints.itemId, id)).limit(1);
    const fp = fpRows[0] ?? null;

    const reporterRows = await db
      .select({ id: users.id, fullName: users.fullName, department: users.department, role: users.role })
      .from(users)
      .where(eq(users.id, item.reporterId))
      .limit(1);

    const historyRows = await db
      .select()
      .from(recoveryHistory)
      .where(eq(recoveryHistory.itemId, id))
      .orderBy(recoveryHistory.createdAt);

    // Fetch potential matches excluding recovered/dismissed unless staff
    const matchCondition =
      item.reportType === 'lost'
        ? eq(itemMatches.lostItemId, id)
        : eq(itemMatches.foundItemId, id);

    const matchRows = await db
      .select()
      .from(itemMatches)
      .where(and(matchCondition, ne(itemMatches.status, 'dismissed')))
      .orderBy(desc(itemMatches.confidenceScore));

    const enrichedMatches = [];
    for (const m of matchRows) {
      const otherId = item.reportType === 'lost' ? m.foundItemId : m.lostItemId;
      const otherRows = await db.select().from(items).where(eq(items.id, otherId)).limit(1);
      const other = otherRows[0];
      if (!other || other.status === 'Recovered' || other.status === 'Archived') continue;
      enrichedMatches.push({
        matchId: m.id,
        confidenceScore: m.confidenceScore,
        matchReasons: m.matchReasons,
        status: m.status,
        otherItem: sanitizeItemForViewer(other, req.dbUser),
      });
    }

    const deskRows = await db
      .select()
      .from(approvedHandoverLocations)
      .where(eq(approvedHandoverLocations.isActive, true));

    const originUrl = process.env['APP_URL'] && process.env['APP_URL'] !== 'MY_APP_URL'
      ? process.env['APP_URL'].replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
    const qrPayload = `${originUrl}${fp?.qrTargetPath ?? `/items/${item.id}`}`;
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#172033', light: '#FFFFFF' },
    });

    const maskRows =
      req.dbUser && (req.dbUser.id === item.reporterId || req.dbUser.role !== 'student')
        ? await db.select().from(privacyMaskRecords).where(eq(privacyMaskRecords.itemId, id))
        : [];

    res.json({
      item: sanitizeItemForViewer(item, req.dbUser, fp),
      reporter: reporterRows[0] ?? { fullName: 'Campus Member', department: 'General', role: 'student' },
      qrDataUrl,
      qrPayload,
      history: historyRows,
      matches: enrichedMatches,
      handoverLocations: deskRows,
      privacyMasks: maskRows,
    });
  } catch (error) {
    console.error('Item detail error:', error);
    res.status(500).json({ error: 'Failed to load item details.' });
  }
});

// Update Item Status (Staff/Admin or Owner Archive)
app.patch('/api/items/:id/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { status, note } = req.body ?? {};
    const allowedStatuses = [
      'Reported',
      'Under Review',
      'Matching',
      'Match Found',
      'Claim Submitted',
      'Verification Pending',
      'Verified',
      'Handover Pending',
      'Recovered',
      'Rejected',
      'Archived',
    ];
    if (!allowedStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid status transition.' });
      return;
    }

    const rows = await db.select().from(items).where(eq(items.id, id)).limit(1);
    const item = rows[0];
    if (!item) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }

    const isStaff = req.dbUser!.role === 'staff' || req.dbUser!.role === 'admin';
    const isOwnerArchiving = req.dbUser!.id === item.reporterId && status === 'Archived';
    if (!isStaff && !isOwnerArchiving) {
      res.status(403).json({ error: 'Only staff or administrators can change item workflow statuses.' });
      return;
    }

    const [updated] = await db
      .update(items)
      .set({ status, updatedAt: new Date() })
      .where(eq(items.id, id))
      .returning();

    await db.insert(recoveryHistory).values({
      itemId: id,
      actorUserId: req.dbUser!.id,
      status,
      note: note ? String(note) : `Status updated to ${status} by ${req.dbUser!.fullName}.`,
    });

    await db.insert(notifications).values({
      userId: item.reporterId,
      title: `Item status: ${status}`,
      titleTa: `பொருள் நிலை: ${status}`,
      message: `Your item "${item.title}" moved to status ${status}.`,
      messageTa: `உங்கள் "${item.title}" பொருளின் நிலை ${status} என மாற்றப்பட்டுள்ளது.`,
      type: 'status',
      relatedItemId: id,
    });

    res.json({ item: sanitizeItemForViewer(updated, req.dbUser) });
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({ error: 'Failed to update item status.' });
  }
});

// Expiry & Archive Management Sweep (Admin/Staff)
app.post('/api/items/expire-sweep', requireAuth, requireStaffOrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const expired = await db
      .update(items)
      .set({ status: 'Archived', updatedAt: now })
      .where(and(lte(items.expiresAt, now), ne(items.status, 'Recovered'), ne(items.status, 'Archived')))
      .returning();

    for (const item of expired) {
      await db.insert(recoveryHistory).values({
        itemId: item.id,
        actorUserId: req.dbUser!.id,
        status: 'Archived',
        note: 'Automatically archived after expiry period.',
      });
    }

    res.json({ archivedCount: expired.length });
  } catch (error) {
    console.error('Expiry sweep error:', error);
    res.status(500).json({ error: 'Failed to run expiry sweep.' });
  }
});

// Smart Matches List & Staff Review (Feature 1)
app.get('/api/matches', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const isStaff = req.dbUser!.role === 'staff' || req.dbUser!.role === 'admin';
    const allMatches = await db
      .select()
      .from(itemMatches)
      .orderBy(desc(itemMatches.confidenceScore));

    const results = [];
    for (const m of allMatches) {
      const lostRows = await db.select().from(items).where(eq(items.id, m.lostItemId)).limit(1);
      const foundRows = await db.select().from(items).where(eq(items.id, m.foundItemId)).limit(1);
      const lost = lostRows[0];
      const found = foundRows[0];
      if (!lost || !found) continue;
      if (lost.status === 'Recovered' || found.status === 'Recovered') continue;
      if (!isStaff && lost.reporterId !== req.dbUser!.id && found.reporterId !== req.dbUser!.id) {
        continue;
      }
      results.push({
        id: m.id,
        confidenceScore: m.confidenceScore,
        matchReasons: m.matchReasons,
        status: m.status,
        reviewNotes: m.reviewNotes,
        lostItem: sanitizeItemForViewer(lost, req.dbUser),
        foundItem: sanitizeItemForViewer(found, req.dbUser),
      });
    }

    res.json({ matches: results });
  } catch (error) {
    console.error('Matches list error:', error);
    res.status(500).json({ error: 'Failed to load matches.' });
  }
});

app.patch('/api/matches/:id/review', requireAuth, requireStaffOrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { status, reviewNotes } = req.body ?? {};
    if (!['active', 'reviewed_valid', 'flagged_suspicious', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Invalid match review status.' });
      return;
    }
    const [updated] = await db
      .update(itemMatches)
      .set({
        status,
        reviewNotes: reviewNotes ? String(reviewNotes) : '',
        reviewedByUserId: req.dbUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(itemMatches.id, id))
      .returning();

    res.json({ match: updated });
  } catch (error) {
    console.error('Match review error:', error);
    res.status(500).json({ error: 'Failed to review match.' });
  }
});

// Claims & Two-Sided Secure Recovery (Feature 5)
app.post('/api/claims', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { itemId, ownershipProof, identifyingDetails, handoverLocationId } = req.body ?? {};
    const parsedItemId = Number(itemId);
    if (!parsedItemId || !ownershipProof || String(ownershipProof).trim().length < 8) {
      res.status(400).json({ error: 'Please provide detailed ownership proof (at least 8 characters).' });
      return;
    }

    const itemRows = await db.select().from(items).where(eq(items.id, parsedItemId)).limit(1);
    const item = itemRows[0];
    if (!item) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    if (item.status === 'Recovered' || item.status === 'Archived') {
      res.status(400).json({ error: 'This item is already recovered or archived.' });
      return;
    }

    const existingUserClaim = await db
      .select()
      .from(claims)
      .where(
        and(
          eq(claims.itemId, parsedItemId),
          eq(claims.claimantId, req.dbUser!.id),
          ne(claims.status, 'Rejected'),
        ),
      )
      .limit(1);

    if (existingUserClaim[0]) {
      res.status(409).json({ error: 'You already have an active claim on this item.' });
      return;
    }

    const [createdClaim] = await db
      .insert(claims)
      .values({
        itemId: parsedItemId,
        claimantId: req.dbUser!.id,
        ownershipProof: String(ownershipProof).trim(),
        identifyingDetails: String(identifyingDetails || '').trim(),
        status: 'Verification Pending',
        handoverLocationId: handoverLocationId ? Number(handoverLocationId) : null,
      })
      .returning();

    await db
      .update(items)
      .set({ status: 'Verification Pending', updatedAt: new Date() })
      .where(eq(items.id, parsedItemId));

    await db.insert(recoveryHistory).values([
      {
        itemId: parsedItemId,
        claimId: createdClaim.id,
        actorUserId: req.dbUser!.id,
        status: 'Claim Submitted',
        note: `Ownership claim #${createdClaim.id} submitted.`,
      },
      {
        itemId: parsedItemId,
        claimId: createdClaim.id,
        actorUserId: req.dbUser!.id,
        status: 'Verification Pending',
        note: 'Awaiting staff ownership verification.',
      },
    ]);

    await db.insert(notifications).values({
      userId: item.reporterId,
      title: 'New ownership claim submitted',
      titleTa: 'புதிய உரிமை கோரிக்கை சமர்ப்பிக்கப்பட்டது',
      message: `A student submitted a claim for "${item.title}". Staff verification is pending.`,
      messageTa: `"${item.title}" பொருளுக்கு உரிமை கோரிக்கை சமர்ப்பிக்கப்பட்டுள்ளது.`,
      type: 'claim',
      relatedItemId: item.id,
    });

    res.status(201).json({ claim: createdClaim });
  } catch (error) {
    console.error('Claim submission error:', error);
    res.status(500).json({ error: 'Failed to submit claim.' });
  }
});

app.get('/api/claims', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const isStaff = req.dbUser!.role === 'staff' || req.dbUser!.role === 'admin';
    const allClaims = await db.select().from(claims).orderBy(desc(claims.createdAt));
    const desks = await db.select().from(approvedHandoverLocations);
    const deskMap = new Map(desks.map((d) => [d.id, d]));

    const enriched = [];
    for (const c of allClaims) {
      const itemRows = await db.select().from(items).where(eq(items.id, c.itemId)).limit(1);
      const item = itemRows[0];
      if (!item) continue;

      const isClaimant = c.claimantId === req.dbUser!.id;
      const isItemReporter = item.reporterId === req.dbUser!.id;
      if (!isStaff && !isClaimant && !isItemReporter) continue;

      const claimantRows = await db
        .select({ id: users.id, fullName: users.fullName, department: users.department, studentId: users.studentId })
        .from(users)
        .where(eq(users.id, c.claimantId))
        .limit(1);

      const hcRows = await db
        .select()
        .from(handoverConfirmations)
        .where(eq(handoverConfirmations.claimId, c.id))
        .limit(1);

      enriched.push({
        id: c.id,
        itemId: c.itemId,
        claimantId: c.claimantId,
        claimant: claimantRows[0] ?? { fullName: 'Campus Student', department: 'General', studentId: '' },
        ownershipProof: isStaff || isClaimant ? c.ownershipProof : 'Confidential to claimant & staff',
        identifyingDetails: isStaff || isClaimant ? c.identifyingDetails : '',
        status: c.status,
        staffNotes: c.staffNotes,
        disputeReason: c.disputeReason,
        handoverLocation: c.handoverLocationId ? deskMap.get(c.handoverLocationId) ?? null : null,
        handoverCodePreview: isStaff || isClaimant ? c.handoverCodePreview : '',
        handoverCodeExpiresAt: c.handoverCodeExpiresAt,
        handoverConfirmation: hcRows[0] ?? null,
        createdAt: c.createdAt,
        item: sanitizeItemForViewer(item, req.dbUser),
      });
    }

    res.json({ claims: enriched });
  } catch (error) {
    console.error('Claims list error:', error);
    res.status(500).json({ error: 'Failed to load claims.' });
  }
});

// Staff Verification -> Approve (generate handover code) / Reject / Dispute
app.patch('/api/claims/:id/verify', requireAuth, requireStaffOrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const claimId = Number(req.params.id);
    const { decision, staffNotes, handoverLocationId } = req.body ?? {};
    if (!['approve', 'reject', 'dispute'].includes(decision)) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }

    const claimRows = await db.select().from(claims).where(eq(claims.id, claimId)).limit(1);
    const claim = claimRows[0];
    if (!claim) {
      res.status(404).json({ error: 'Claim not found.' });
      return;
    }
    if (claim.status === 'Recovered') {
      res.status(400).json({ error: 'Item handover already completed.' });
      return;
    }

    const itemRows = await db.select().from(items).where(eq(items.id, claim.itemId)).limit(1);
    const item = itemRows[0];
    if (!item) {
      res.status(404).json({ error: 'Associated item not found.' });
      return;
    }

    if (decision === 'approve') {
      let locId = handoverLocationId ? Number(handoverLocationId) : claim.handoverLocationId;
      if (!locId) {
        const firstDesk = await db
          .select()
          .from(approvedHandoverLocations)
          .where(eq(approvedHandoverLocations.isActive, true))
          .limit(1);
        locId = firstDesk[0]?.id ?? null;
      }

      const rawCode = generateHandoverCode();
      const expiresAt = new Date(Date.now() + 48 * 3600000);

      const [updated] = await db
        .update(claims)
        .set({
          status: 'Handover Pending',
          staffReviewerId: req.dbUser!.id,
          staffNotes: String(staffNotes || 'Ownership proof verified by campus staff.'),
          handoverLocationId: locId,
          handoverCodeHash: hashToken(rawCode),
          handoverCodePreview: rawCode,
          handoverCodeExpiresAt: expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(claims.id, claimId))
        .returning();

      await db
        .insert(handoverConfirmations)
        .values({
          claimId,
          itemId: item.id,
          handoverLocationId: locId,
        })
        .onConflictDoNothing();

      await db
        .update(items)
        .set({ status: 'Handover Pending', updatedAt: new Date() })
        .where(eq(items.id, item.id));

      await db.insert(recoveryHistory).values([
        {
          itemId: item.id,
          claimId,
          actorUserId: req.dbUser!.id,
          status: 'Verified',
          note: `Ownership verified by staff ${req.dbUser!.fullName}.`,
        },
        {
          itemId: item.id,
          claimId,
          actorUserId: req.dbUser!.id,
          status: 'Handover Pending',
          note: 'Time-limited 48-hour handover code generated for safe campus desk exchange.',
        },
      ]);

      await db.insert(notifications).values({
        userId: claim.claimantId,
        title: 'Claim verified — handover code ready',
        titleTa: 'உரிமை சரிபார்க்கப்பட்டது — ஒப்படைப்பு குறியீடு தயார்',
        message: `Your claim for "${item.title}" is verified. Handover code: ${rawCode}. Bring your student ID to the assigned campus desk.`,
        messageTa: `"${item.title}" பொருளுக்கான உரிமை சரிபார்க்கப்பட்டது. குறியீடு: ${rawCode}.`,
        type: 'handover',
        relatedItemId: item.id,
      });

      res.json({ claim: updated, handoverCode: rawCode });
      return;
    }

    const nextStatus = decision === 'reject' ? 'Rejected' : 'Disputed';
    const [updated] = await db
      .update(claims)
      .set({
        status: nextStatus,
        staffReviewerId: req.dbUser!.id,
        staffNotes: String(staffNotes || ''),
        updatedAt: new Date(),
      })
      .where(eq(claims.id, claimId))
      .returning();

    if (decision === 'reject') {
      await db
        .update(items)
        .set({ status: 'Rejected', updatedAt: new Date() })
        .where(eq(items.id, item.id));
    }

    await db.insert(recoveryHistory).values({
      itemId: item.id,
      claimId,
      actorUserId: req.dbUser!.id,
      status: nextStatus,
      note: staffNotes ? String(staffNotes) : `Claim marked ${nextStatus}.`,
    });

    await db.insert(notifications).values({
      userId: claim.claimantId,
      title: `Claim ${nextStatus}`,
      titleTa: `உரிமை கோரிக்கை நிலை: ${nextStatus}`,
      message: `Your claim on "${item.title}" was marked ${nextStatus}. ${staffNotes || ''}`,
      messageTa: `"${item.title}" கோரிக்கை ${nextStatus} என குறிக்கப்பட்டது.`,
      type: 'claim',
      relatedItemId: item.id,
    });

    res.json({ claim: updated });
  } catch (error) {
    console.error('Claim verify error:', error);
    res.status(500).json({ error: 'Failed to verify claim.' });
  }
});

// Two-Sided Handover Confirmation (Owner + Finder/Staff)
app.post('/api/claims/:id/handover/confirm', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const claimId = Number(req.params.id);
    const { handoverCode, side } = req.body ?? {};
    const claimRows = await db.select().from(claims).where(eq(claims.id, claimId)).limit(1);
    const claim = claimRows[0];
    if (!claim) {
      res.status(404).json({ error: 'Claim not found.' });
      return;
    }
    if (claim.status === 'Recovered') {
      res.status(409).json({ error: 'Handover already completed for this claim.' });
      return;
    }
    if (claim.status !== 'Handover Pending') {
      res.status(400).json({ error: 'Claim must be verified before handover confirmation.' });
      return;
    }
    if (claim.handoverCodeExpiresAt && claim.handoverCodeExpiresAt < new Date()) {
      res.status(400).json({ error: 'Handover code has expired. Ask staff to re-verify.' });
      return;
    }

    const itemRows = await db.select().from(items).where(eq(items.id, claim.itemId)).limit(1);
    const item = itemRows[0];
    if (!item) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }

    const isClaimant = req.dbUser!.id === claim.claimantId;
    const isStaff = req.dbUser!.role === 'staff' || req.dbUser!.role === 'admin';
    const isFinder = req.dbUser!.id === item.reporterId;

    if (!isClaimant && !isStaff && !isFinder) {
      res.status(403).json({ error: 'You are not authorized to confirm this handover.' });
      return;
    }

    const cleanCode = String(handoverCode || '').trim().toUpperCase();
    if (!cleanCode || hashToken(cleanCode) !== claim.handoverCodeHash) {
      res.status(400).json({ error: 'Invalid handover verification code.' });
      return;
    }

    const hcRows = await db
      .select()
      .from(handoverConfirmations)
      .where(eq(handoverConfirmations.claimId, claimId))
      .limit(1);
    const hc = hcRows[0];
    if (!hc) {
      res.status(404).json({ error: 'Handover session missing.' });
      return;
    }

   
const now = new Date();

if (side !== 'owner' && side !== 'staff_or_finder') {
  res.status(400).json({ error: 'Invalid handover confirmation side.' });
  return;
}

const confirmAsOwner = side === 'owner';
const confirmAsStaffOrFinder = side === 'staff_or_finder';

if (confirmAsOwner && !isClaimant) {
  res.status(403).json({ error: 'Only the claimant can confirm as owner.' });
  return;
}

if (confirmAsStaffOrFinder && !isStaff && !isFinder) {
  res.status(403).json({ error: 'Only staff or the finder can confirm this side.' });
  return;
}

// Prevent the same account from confirming both sides.
if (
  confirmAsOwner &&
  hc.staffOrFinderConfirmed &&
  hc.staffOrFinderUserId === req.dbUser!.id
) {
  res.status(403).json({ error: 'The same user cannot confirm both sides.' });
  return;
}

if (confirmAsStaffOrFinder && req.dbUser!.id === claim.claimantId) {
  res.status(403).json({ error: 'The claimant cannot confirm both sides.' });
  return;
}

const nextOwnerConfirmed = hc.ownerConfirmed || confirmAsOwner;
const nextStaffOrFinderConfirmed =
  hc.staffOrFinderConfirmed || confirmAsStaffOrFinder;

const bothConfirmed = nextOwnerConfirmed && nextStaffOrFinderConfirmed;

const [updatedHc] = await db
  .update(handoverConfirmations)
  .set({
    ownerConfirmed: nextOwnerConfirmed,
    ownerConfirmedAt:
      confirmAsOwner && !hc.ownerConfirmed ? now : hc.ownerConfirmedAt,
    staffOrFinderConfirmed: nextStaffOrFinderConfirmed,
    staffOrFinderUserId: confirmAsStaffOrFinder
      ? req.dbUser!.id
      : hc.staffOrFinderUserId,
    staffOrFinderConfirmedAt:
      confirmAsStaffOrFinder && !hc.staffOrFinderConfirmed
        ? now
        : hc.staffOrFinderConfirmedAt,
    codeValidatedAt: hc.codeValidatedAt ?? now,
    completedAt: bothConfirmed ? now : null,
  })
  .where(eq(handoverConfirmations.id, hc.id))
  .returning();


    if (bothConfirmed) {
      await db
        .update(claims)
        .set({ status: 'Recovered', updatedAt: now })
        .where(eq(claims.id, claimId));

      await db
        .update(items)
        .set({ status: 'Recovered', updatedAt: now })
        .where(eq(items.id, item.id));

      await db.insert(recoveryHistory).values({
        itemId: item.id,
        claimId,
        actorUserId: req.dbUser!.id,
        status: 'Recovered',
        note: 'Two-sided handover completed! Both owner and staff/finder validated the secure handover code.',
      });

      await awardPointsAndBadges(item.reporterId, 50, `Successful recovery completed for ${item.title}`, item.id);
      if (claim.claimantId !== item.reporterId) {
        await awardPointsAndBadges(claim.claimantId, 20, `Recovered personal item: ${item.title}`, item.id);
      }

      await db.insert(notifications).values([
        {
          userId: claim.claimantId,
          title: 'Item recovery completed!',
          titleTa: 'பொருள் மீட்பு நிறைவடைந்தது!',
          message: `"${item.title}" has been officially marked Recovered.`,
          messageTa: `"${item.title}" அதிகாரப்பூர்வமாக மீட்கப்பட்டது என குறிக்கப்பட்டது.`,
          type: 'handover',
          relatedItemId: item.id,
        },
        {
          userId: item.reporterId,
          title: 'Recovery points awarded (+50 pts)',
          titleTa: 'மீட்பு புள்ளிகள் வழங்கப்பட்டன (+50)',
          message: `Thank you! "${item.title}" was safely returned to its owner.`,
          messageTa: `நன்றி! "${item.title}" பாதுகாப்பாக உரிமையாளரிடம் ஒப்படைக்கப்பட்டது.`,
          type: 'handover',
          relatedItemId: item.id,
        },
      ]);
    }

    res.json({
      handoverConfirmation: updatedHc,
      completed: bothConfirmed,
    });
  } catch (error) {
    console.error('Handover confirm error:', error);
    res.status(500).json({ error: 'Failed to confirm handover.' });
  }
});

// Raise Claim Dispute
app.post('/api/claims/:id/dispute', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const claimId = Number(req.params.id);
    const { disputeReason } = req.body ?? {};
    if (!disputeReason || String(disputeReason).trim().length < 5) {
      res.status(400).json({ error: 'Please explain the dispute reason.' });
      return;
    }

    const claimRows = await db.select().from(claims).where(eq(claims.id, claimId)).limit(1);
    const claim = claimRows[0];
    if (!claim) {
      res.status(404).json({ error: 'Claim not found.' });
      return;
    }

    const [updated] = await db
      .update(claims)
      .set({
        status: 'Disputed',
        disputeReason: String(disputeReason).trim(),
        updatedAt: new Date(),
      })
      .where(eq(claims.id, claimId))
      .returning();

    await db.insert(recoveryHistory).values({
      itemId: claim.itemId,
      claimId,
      actorUserId: req.dbUser!.id,
      status: 'Disputed',
      note: `Dispute logged: ${String(disputeReason).trim()}`,
    });

    res.json({ claim: updated });
  } catch (error) {
    console.error('Dispute error:', error);
    res.status(500).json({ error: 'Failed to submit dispute.' });
  }
});

// Safe Handover Locations (Feature 10)
app.get('/api/handover-locations', async (_req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(approvedHandoverLocations)
      .orderBy(approvedHandoverLocations.id);
    res.json({ locations: rows });
  } catch (error) {
    console.error('Locations load error:', error);
    res.status(500).json({ error: 'Failed to load campus handover points.' });
  }
});

app.post('/api/handover-locations', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { name, nameTa, building, deskHours, instructions, securityLevel } = req.body ?? {};
    if (!name || !building || !deskHours) {
      res.status(400).json({ error: 'Location name, building, and hours are required.' });
      return;
    }
    const [created] = await db
      .insert(approvedHandoverLocations)
      .values({
        name: String(name).trim(),
        nameTa: String(nameTa || name).trim(),
        building: String(building).trim(),
        deskHours: String(deskHours).trim(),
        instructions: String(instructions || 'Verify handover code and ID card.').trim(),
        securityLevel: String(securityLevel || 'Staff Supervised').trim(),
        isActive: true,
      })
      .returning();

    res.status(201).json({ location: created });
  } catch (error) {
    console.error('Create location error:', error);
    res.status(500).json({ error: 'Failed to add handover location.' });
  }
});

// CampusFind Recovery Assistant (Feature 2)
app.post('/api/assistant/chat', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const { message, language, history } = req.body ?? {};
    if (!message || String(message).trim().length === 0) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const result = await handleAssistantMessage({
      message: String(message).trim(),
      language: language === 'ta' ? 'ta' : 'en',
      history: Array.isArray(history) ? history : [],
    });
    res.json(result);
  } catch (error) {
    console.error('Assistant chat error:', error);
    res.status(500).json({ error: 'Recovery Assistant encountered an error. Please try again.' });
  }
});

// Campus Recovery Analytics Dashboard (Feature 6)
app.get('/api/analytics', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const { dateFrom, dateTo, category, location } = req.query;

    const conditions = [];
    if (dateFrom) conditions.push(gte(items.eventDate, String(dateFrom)));
    if (dateTo) conditions.push(lte(items.eventDate, String(dateTo)));
    if (category && category !== 'all') conditions.push(eq(items.category, String(category)));
    if (location && location !== 'all') conditions.push(ilike(items.location, `%${String(location)}%`));

    const filteredItems = await db
      .select()
      .from(items)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    const allClaims = await db.select().from(claims);
    const completedHandovers = await db
      .select()
      .from(handoverConfirmations)
      .where(sql`${handoverConfirmations.completedAt} IS NOT NULL`);

    const totalLost = filteredItems.filter((i) => i.reportType === 'lost').length;
    const totalFound = filteredItems.filter((i) => i.reportType === 'found').length;
    const totalRecovered = filteredItems.filter((i) => i.status === 'Recovered').length;
    const totalItems = filteredItems.length;
    const recoveryRate = totalItems > 0 ? Math.round((totalRecovered / totalItems) * 100) : 0;

    const pendingClaims = allClaims.filter((c) =>
      ['Verification Pending', 'Handover Pending', 'Verified'].includes(c.status),
    ).length;
    const rejectedClaims = allClaims.filter((c) => c.status === 'Rejected').length;

    // Average recovery time from actual DB timestamps
    let avgRecoveryHours = 0;
    if (completedHandovers.length > 0) {
      const itemMap = new Map(filteredItems.map((i) => [i.id, i]));
      let totalHrs = 0;
      let validCount = 0;
      for (const hc of completedHandovers) {
        const it = itemMap.get(hc.itemId);
        if (it && hc.completedAt) {
          const hrs = Math.max(1, (hc.completedAt.getTime() - it.createdAt.getTime()) / 3600000);
          totalHrs += hrs;
          validCount++;
        }
      }
      if (validCount > 0) avgRecoveryHours = Math.round(totalHrs / validCount);
    }

    const categoryMap = new Map<string, number>();
    const locationMap = new Map<string, number>();
    const monthlyMap = new Map<string, { lost: number; found: number; recovered: number }>();

    for (const item of filteredItems) {
      categoryMap.set(item.category, (categoryMap.get(item.category) ?? 0) + 1);
      locationMap.set(item.location, (locationMap.get(item.location) ?? 0) + 1);
      const monthKey = item.eventDate.slice(0, 7) || item.createdAt.toISOString().slice(0, 7);
      const entry = monthlyMap.get(monthKey) ?? { lost: 0, found: 0, recovered: 0 };
      if (item.reportType === 'lost') entry.lost++;
      else entry.found++;
      if (item.status === 'Recovered') entry.recovered++;
      monthlyMap.set(monthKey, entry);
    }

    const categoryBreakdown = Array.from(categoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const locationBreakdown = Array.from(locationMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const monthlyTrends = Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, counts]) => ({ month, ...counts }));

    res.json({
      dataSource: 'historical_postgresql_records',
      summary: {
        totalLost,
        totalFound,
        totalRecovered,
        pendingClaims,
        rejectedClaims,
        recoveryRate,
        avgRecoveryHours,
      },
      categoryBreakdown,
      locationBreakdown,
      monthlyTrends,
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Failed to compute analytics.' });
  }
});

// Notifications
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.dbUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Notifications error:', error);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to clear notifications.' });
  }
});

// Recovery History Feed
app.get('/api/recovery-history', optionalAuth, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select({
        id: recoveryHistory.id,
        itemId: recoveryHistory.itemId,
        claimId: recoveryHistory.claimId,
        status: recoveryHistory.status,
        note: recoveryHistory.note,
        createdAt: recoveryHistory.createdAt,
        itemTitle: items.title,
        reportType: items.reportType,
        category: items.category,
        location: items.location,
      })
      .from(recoveryHistory)
      .innerJoin(items, eq(recoveryHistory.itemId, items.id))
      .orderBy(desc(recoveryHistory.createdAt))
      .limit(80);
    res.json({ history: rows });
  } catch (error) {
    console.error('History load error:', error);
    res.status(500).json({ error: 'Failed to load recovery history.' });
  }
});

// Admin Overview & RBAC
app.get('/api/admin/overview', requireAuth, requireStaffOrAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    const logs = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(40);
    const locations = await db.select().from(approvedHandoverLocations);
    res.json({
      users: allUsers.map(sanitizePublicUser),
      activityLogs: logs,
      locations,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

app.patch('/api/admin/users/:id/role', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const targetId = Number(req.params.id);
    const { role } = req.body ?? {};
    if (!['student', 'staff', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ role, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning();

    await db.insert(activityLogs).values({
      userId: req.dbUser!.id,
      action: 'UPDATE_USER_ROLE',
      entityType: 'user',
      entityId: targetId,
      details: { role },
    });

    res.json({ user: sanitizePublicUser(updated) });
  } catch (error) {
    console.error('Role update error:', error);
    res.status(500).json({ error: 'Failed to update user role.' });
  }
});

// Vite / Static Serving on Port 3000
async function startServer() {
  const PORT = 3000;
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        ws: { server: httpServer },
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusFind server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
