import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  approvedHandoverLocations,
  itemFingerprints,
  items,
  recoveryHistory,
  users,
} from '../db/schema.ts';
import { runSmartMatchingForItem } from './matchingEngine.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    console.error('Seed check error:', err);
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const locCount = await db.select({ value: count() }).from(approvedHandoverLocations);
  if ((locCount[0]?.value ?? 0) === 0) {
    await db
      .insert(approvedHandoverLocations)
      .values([
        {
          name: 'Central Campus Security Desk',
          nameTa: 'மத்திய வளாக பாதுகாப்பு மையம்',
          building: 'Main Gate Administration Wing, Ground Floor',
          deskHours: '24/7 Supervised Desk',
          instructions: 'Present your digital CampusFind handover code and valid student/staff ID card.',
          securityLevel: '24/7 Security Verified',
          isActive: true,
        },
        {
          name: 'Student Affairs Office — Block A',
          nameTa: 'மாணவர் நல அலுவலகம் — தொகுதி A',
          building: 'Academic Block A, Room 104',
          deskHours: 'Mon–Sat · 08:30 AM – 05:30 PM',
          instructions: 'Staff verifies ownership proof and logs dual handover confirmation.',
          securityLevel: 'Staff Supervised',
          isActive: true,
        },
        {
          name: 'Central Library Circulation Counter',
          nameTa: 'மத்திய நூலக உதவி மையம்',
          building: 'Dr. APJ Abdul Kalam Central Library, Lobby',
          deskHours: 'Mon–Sat · 08:00 AM – 08:00 PM',
          instructions: 'Ideal for laptops, notebooks, chargers, and study accessories.',
          securityLevel: 'CCTV & Staff Monitored',
          isActive: true,
        },
        {
          name: 'Engineering Block Reception Desk',
          nameTa: 'பொறியியல் தொகுதி வரவேற்பு மையம்',
          building: 'Engineering & Labs Complex, Entrance Foyer',
          deskHours: 'Mon–Fri · 08:30 AM – 06:00 PM',
          instructions: 'Verify item fingerprint code with the floor coordinator before release.',
          securityLevel: 'Staff Supervised',
          isActive: true,
        },
        {
          name: 'Hostel & Campus Commons Helpdesk',
          nameTa: 'விடுதி மற்றும் வளாக உதவி மையம்',
          building: 'Student Commons Atrium, Desk 2',
          deskHours: 'Daily · 07:00 AM – 09:00 PM',
          instructions: 'Both claimant and finder/staff must enter confirmation at the counter.',
          securityLevel: 'Warden & Staff Supervised',
          isActive: true,
        },
      ])
      .onConflictDoNothing();
  }

  const itemCount = await db.select({ value: count() }).from(items);
  if ((itemCount[0]?.value ?? 0) > 0) return;

  let deskUsers = await db
    .select()
    .from(users)
    .where(eq(users.uid, 'campus_desk_reporter'))
    .limit(1);

  if (!deskUsers[0]) {
    deskUsers = await db
      .insert(users)
      .values({
        uid: 'campus_desk_reporter',
        email: 'desk-records@campusfind.edu',
        fullName: 'Campus Lost & Found Desk',
        department: 'Campus Administration',
        role: 'staff',
        recoveryPoints: 120,
        badges: ['campus_guardian', 'honest_finder'],
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { fullName: 'Campus Lost & Found Desk' },
      })
      .returning();
  }

  const deskUser = deskUsers[0];
  if (!deskUser) return;

  const today = new Date();
  const fmt = (daysAgo: number) => {
    const d = new Date(today.getTime() - daysAgo * 86400000);
    return d.toISOString().slice(0, 10);
  };

  const sampleItems = [
    {
      reportType: 'found',
      title: 'Silver Aluminum Ultrabook Laptop',
      category: 'Electronics',
      color: 'Silver',
      brand: 'Apple',
      location: 'Central Library',
      eventDate: fmt(2),
      description: 'Found on a second-floor oak reading table near the east windows beside a blue notebook.',
      identifyingFeatures: 'Minimalist geometric polyhedron decal near lower right palm rest.',
      status: 'Matching',
      publicImageUrl: '/src/assets/images/item_sample_laptop_1797088371864.jpg',
      originalImageUrl: '/src/assets/images/item_sample_laptop_1797088371864.jpg',
      stickers: 'Geometric triangle decal on palm rest',
      patterns: 'Brushed aluminum body',
      uniqueMarks: 'Tiny scratch on bottom left hinge',
      fp: 'CF-FP-2026-LP842',
    },
    {
      reportType: 'lost',
      title: 'Silver MacBook Ultrabook with Geometric Sticker',
      category: 'Electronics',
      color: 'Silver',
      brand: 'Apple',
      location: 'Central Library',
      eventDate: fmt(3),
      description: 'Left my silver laptop on the second floor study desk near the windows after afternoon lecture.',
      identifyingFeatures: 'Geometric line sticker on right wrist rest and serial ending 94K.',
      status: 'Matching',
      publicImageUrl: '/src/assets/images/item_sample_laptop_1797088371864.jpg',
      originalImageUrl: '/src/assets/images/item_sample_laptop_1797088371864.jpg',
      stickers: 'Geometric line decal on palm rest',
      patterns: 'Matte silver finish',
      uniqueMarks: 'Serial ends with 94K',
      fp: 'CF-FP-2026-LP119',
    },
    {
      reportType: 'found',
      title: 'Matte Charcoal Wireless Over-Ear Headphones',
      category: 'Electronics',
      color: 'Charcoal Black',
      brand: 'Aura Audio',
      location: 'Central Library',
      eventDate: fmt(4),
      description: 'Discovered inside a dark fabric zippered hard case at Study Pod 4.',
      identifyingFeatures: 'Charcoal matte earcups with Aura Audio engraving and dual-zipper fabric case.',
      status: 'Reported',
      publicImageUrl: '/src/assets/images/item_sample_headphones_1797088372415.jpg',
      originalImageUrl: '/src/assets/images/item_sample_headphones_1797088372415.jpg',
      stickers: 'None',
      patterns: 'Woven charcoal hard case',
      uniqueMarks: 'Small scuff near right slider',
      fp: 'CF-FP-2026-HP305',
    },
    {
      reportType: 'found',
      title: 'Navy Leather Cardholder Wallet & Metal Key Tag',
      category: 'Wallets & Keys',
      color: 'Navy Blue',
      brand: 'College Crest',
      location: 'Student Commons Atrium',
      eventDate: fmt(1),
      description: 'Turned in at the Commons reception counter with an attached silver metal key fob.',
      identifyingFeatures: 'Two cards inside navy leather sleeve plus single silver key on steel ring.',
      status: 'Reported',
      publicImageUrl: '/src/assets/images/item_sample_wallet_1797088371671.jpg',
      originalImageUrl: '/src/assets/images/item_sample_wallet_1797088371671.jpg',
      stickers: 'Crest emblem stamped in gold',
      patterns: 'Pebbled navy leather',
      uniqueMarks: 'Engraved room tag on steel fob',
      fp: 'CF-FP-2026-WL774',
    },
    {
      reportType: 'found',
      title: 'Royal Blue Campus Lanyard & Masked ID Holder',
      category: 'ID Cards & Documents',
      color: 'Royal Blue',
      brand: 'Campus Official',
      location: 'Engineering Block A',
      eventDate: fmt(5),
      description: 'Found near Lecture Hall 204 entrance. Card personal details protected via Privacy Shield.',
      identifyingFeatures: 'Woven blue strap with silver lobster clasp and frosted translucent sleeve.',
      status: 'Under Review',
      publicImageUrl: '/src/assets/images/item_sample_idcard_1797088371950.jpg',
      originalImageUrl: '/src/assets/images/item_sample_idcard_1797088371950.jpg',
      hasPrivacyMask: true,
      stickers: 'Library barcode on back',
      patterns: 'Twill weave lanyard',
      uniqueMarks: 'Roll number verified by staff only',
      fp: 'CF-FP-2026-ID520',
    },
    {
      reportType: 'found',
      title: 'Recovered Scientific Calculator & Lab Manual',
      category: 'Books & Notes',
      color: 'Black',
      brand: 'Casio',
      location: 'Physics Lab Wing',
      eventDate: fmt(9),
      description: 'Recovered and verified through two-sided handover at Engineering Desk.',
      identifyingFeatures: 'Initials written inside battery cover.',
      status: 'Recovered',
      publicImageUrl: '',
      originalImageUrl: '',
      stickers: 'Department lab sticker',
      patterns: 'Matte black casing',
      uniqueMarks: 'Initials A.K. inside back slide',
      fp: 'CF-FP-2026-BK091',
    },
  ];

  for (const sample of sampleItems) {
    const expiresAt = new Date(Date.now() + 60 * 86400000);
    const [inserted] = await db
      .insert(items)
      .values({
        reporterId: deskUser.id,
        reportType: sample.reportType,
        title: sample.title,
        category: sample.category,
        color: sample.color,
        brand: sample.brand,
        location: sample.location,
        eventDate: sample.eventDate,
        description: sample.description,
        identifyingFeatures: sample.identifyingFeatures,
        status: sample.status,
        publicImageUrl: sample.publicImageUrl,
        originalImageUrl: sample.originalImageUrl,
        hasPrivacyMask: Boolean(sample.hasPrivacyMask),
        expiresAt,
      })
      .returning();

    if (!inserted) continue;

    await db.insert(itemFingerprints).values({
      itemId: inserted.id,
      fingerprintCode: sample.fp,
      brand: sample.brand,
      color: sample.color,
      stickers: sample.stickers,
      patterns: sample.patterns,
      uniqueMarks: sample.uniqueMarks,
      qrTargetPath: `/items/${inserted.id}?fp=${sample.fp}`,
    });

    await db.insert(recoveryHistory).values({
      itemId: inserted.id,
      actorUserId: deskUser.id,
      status: 'Reported',
      note: `${sample.reportType === 'lost' ? 'Lost' : 'Found'} item registered with Fingerprint ${sample.fp}.`,
    });

    if (sample.status === 'Recovered') {
      await db.insert(recoveryHistory).values({
        itemId: inserted.id,
        actorUserId: deskUser.id,
        status: 'Recovered',
        note: 'Two-sided handover verified and completed at approved campus desk.',
      });
    }

    await runSmartMatchingForItem(inserted);
  }
}
