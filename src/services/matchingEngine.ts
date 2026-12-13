import { and, desc, eq, ne, notInArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  duplicateDetectionRecords,
  itemFingerprints,
  itemMatches,
  items,
  notifications,
  recoveryHistory,
} from '../db/schema.ts';

type ItemRow = typeof items.$inferSelect;
type FingerprintRow = typeof itemFingerprints.$inferSelect;

const COLOR_SYNONYMS: Record<string, string[]> = {
  black: ['black', 'charcoal', 'matte black', 'dark', 'obsidian', 'graphite'],
  blue: ['blue', 'navy', 'indigo', 'royal blue', 'sky blue', 'cobalt', 'slate blue'],
  silver: ['silver', 'grey', 'gray', 'metallic', 'aluminum', 'space gray'],
  white: ['white', 'cream', 'ivory', 'pearl', 'off-white'],
  red: ['red', 'crimson', 'maroon', 'burgundy'],
  green: ['green', 'olive', 'emerald', 'mint', 'teal'],
  brown: ['brown', 'tan', 'leather', 'beige', 'camel', 'khaki'],
  gold: ['gold', 'yellow', 'amber', 'brass'],
  purple: ['purple', 'violet', 'lavender'],
};

function normalizeColorFamily(raw: string): string {
  const lower = raw.trim().toLowerCase();
  for (const [family, terms] of Object.entries(COLOR_SYNONYMS)) {
    if (terms.some((t) => lower.includes(t))) return family;
  }
  return lower;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['the', 'and', 'with', 'near', 'from', 'lost', 'found', 'item'].includes(w));
}

function jaccardOverlap(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export interface ComputedMatchResult {
  confidenceScore: number;
  matchReasons: string[];
}

export function computeWeightedMatch(
  lostItem: ItemRow,
  foundItem: ItemRow,
  lostFp?: FingerprintRow | null,
  foundFp?: FingerprintRow | null,
): ComputedMatchResult {
  let score = 0;
  const reasons: string[] = [];

  // 1. Category (25 pts)
  if (lostItem.category.toLowerCase() === foundItem.category.toLowerCase()) {
    score += 25;
    reasons.push(`Exact category match: ${lostItem.category} (+25%)`);
  }

  // 2. Title & Name Similarity (25 pts)
  const titleSim = jaccardOverlap(tokenize(lostItem.title), tokenize(foundItem.title));
  if (titleSim > 0) {
    const pts = Math.round(titleSim * 25);
    if (pts > 0) {
      score += pts;
      reasons.push(`Item name similarity (${Math.round(titleSim * 100)}% overlap, +${pts}%)`);
    }
  }

  // 3. Color Family Match (15 pts)
  const lostColor = normalizeColorFamily(lostItem.color);
  const foundColor = normalizeColorFamily(foundItem.color);
  if (lostColor && foundColor && lostColor === foundColor) {
    score += 15;
    reasons.push(`Color match: ${lostItem.color} / ${foundItem.color} (+15%)`);
  }

  // 4. Brand Match (10 pts)
  const lBrand = (lostFp?.brand || lostItem.brand || '').trim().toLowerCase();
  const fBrand = (foundFp?.brand || foundItem.brand || '').trim().toLowerCase();
  if (lBrand && fBrand && (lBrand === fBrand || lBrand.includes(fBrand) || fBrand.includes(lBrand))) {
    score += 10;
    reasons.push(`Brand match: ${lostItem.brand || foundItem.brand} (+10%)`);
  }

  // 5. Location Proximity (10 pts)
  const lLoc = lostItem.location.trim().toLowerCase();
  const fLoc = foundItem.location.trim().toLowerCase();
  if (lLoc === fLoc) {
    score += 10;
    reasons.push(`Exact campus location: ${lostItem.location} (+10%)`);
  } else if (jaccardOverlap(tokenize(lLoc), tokenize(fLoc)) >= 0.34) {
    score += 6;
    reasons.push(`Nearby campus zone: ${lostItem.location} / ${foundItem.location} (+6%)`);
  }

  // 6. Date Proximity (10 pts)
  const lostTime = Date.parse(lostItem.eventDate);
  const foundTime = Date.parse(foundItem.eventDate);
  if (!Number.isNaN(lostTime) && !Number.isNaN(foundTime)) {
    const diffDays = (foundTime - lostTime) / (1000 * 60 * 60 * 24);
    if (diffDays >= -1 && diffDays <= 5) {
      score += 10;
      reasons.push(`Timeline alignment (${Math.max(0, Math.round(diffDays))} days apart, +10%)`);
    } else if (diffDays >= -2 && diffDays <= 14) {
      score += 5;
      reasons.push(`Reasonable date window (${Math.round(Math.abs(diffDays))} days apart, +5%)`);
    }
  }

  // 7. Description & Fingerprint Features (15 pts)
  const lDescTokens = tokenize(
    `${lostItem.description} ${lostItem.identifyingFeatures} ${lostFp?.stickers ?? ''} ${lostFp?.patterns ?? ''} ${lostFp?.uniqueMarks ?? ''}`,
  );
  const fDescTokens = tokenize(
    `${foundItem.description} ${foundItem.identifyingFeatures} ${foundFp?.stickers ?? ''} ${foundFp?.patterns ?? ''} ${foundFp?.uniqueMarks ?? ''}`,
  );
  const featureSim = jaccardOverlap(lDescTokens, fDescTokens);
  if (featureSim > 0.08) {
    const pts = Math.min(15, Math.max(3, Math.round(featureSim * 30)));
    score += pts;
    reasons.push(`Description & fingerprint marker overlap (+${pts}%)`);
  }

  return {
    confidenceScore: Math.min(100, score),
    matchReasons: reasons,
  };
}


export async function runSmartMatchingForItem(newItem: ItemRow): Promise<number> {
  if (newItem.status === 'Recovered' || newItem.status === 'Archived') return 0;

  const oppositeType = newItem.reportType === 'lost' ? 'found' : 'lost';

  const candidates = await db
    .select()
    .from(items)
    .where(
      and(
        eq(items.reportType, oppositeType),
        notInArray(items.status, ['Recovered', 'Archived', 'Rejected']),
      ),
    )
    .orderBy(desc(items.createdAt))
    .limit(60);

  if (candidates.length === 0) return 0;

  let matches: Array<{
    item_id: number;
    similarity_score: number;
    matched_attributes: string[];
  }> = [];

  // Call Python AI API
  try {
    const pythonApiUrl = process.env.PYTHON_API_URL;
    const pythonApiSecret = process.env.PYTHON_API_SECRET;

    if (!pythonApiUrl || !pythonApiSecret) {
      throw new Error('Python API environment variables are missing');
    }

    const response = await fetch(
      `${pythonApiUrl.replace(/\/$/, '')}/ai/match`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Secret': pythonApiSecret,
        },
        body: JSON.stringify({
          item_id: newItem.id,
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Python API returned ${response.status}`);
    }

    const result = await response.json();

    if (result.status !== 'success' || !Array.isArray(result.matches)) {
      throw new Error('Invalid Python AI response');
    }

    matches = result.matches;
    console.log(`Python AI matching successful for item ${newItem.id}`);

  } catch (error) {
    console.error('Python AI matching failed. Using Node.js fallback:', error);

    // Fallback to existing Node.js matching engine
    const newFpRows = await db
      .select()
      .from(itemFingerprints)
      .where(eq(itemFingerprints.itemId, newItem.id))
      .limit(1);

    const newFp = newFpRows[0] ?? null;

    for (const candidate of candidates) {
      const candFpRows = await db
        .select()
        .from(itemFingerprints)
        .where(eq(itemFingerprints.itemId, candidate.id))
        .limit(1);

      const candFp = candFpRows[0] ?? null;

      const lostItem = newItem.reportType === 'lost' ? newItem : candidate;
      const foundItem = newItem.reportType === 'found' ? newItem : candidate;
      const lostFp = newItem.reportType === 'lost' ? newFp : candFp;
      const foundFp = newItem.reportType === 'found' ? newFp : candFp;

      const result = computeWeightedMatch(lostItem, foundItem, lostFp, foundFp);

      if (result.confidenceScore >= 45) {
        matches.push({
          item_id: candidate.id,
          similarity_score: result.confidenceScore,
          matched_attributes: result.matchReasons,
        });
      }
    }
  }

  let matchesCreated = 0;

  for (const match of matches) {
    const candidate = candidates.find((item) => item.id === match.item_id);

    if (!candidate || match.similarity_score < 45) continue;

    const lostItem = newItem.reportType === 'lost' ? newItem : candidate;
    const foundItem = newItem.reportType === 'found' ? newItem : candidate;

    await db
      .insert(itemMatches)
      .values({
        lostItemId: lostItem.id,
        foundItemId: foundItem.id,
        confidenceScore: match.similarity_score,
        matchReasons: match.matched_attributes,
        status: 'active',
      })
      .onConflictDoUpdate({
        target: [itemMatches.lostItemId, itemMatches.foundItemId],
        set: {
          confidenceScore: match.similarity_score,
          matchReasons: match.matched_attributes,
          updatedAt: new Date(),
        },
      });

    matchesCreated++;

    if (match.similarity_score >= 60) {
      await db.insert(notifications).values([
        {
          userId: lostItem.reporterId,
          title: `Potential match found (${match.similarity_score}%)`,
          titleTa: `சாத்தியமான பொருள் பொருத்தம் (${match.similarity_score}%)`,
          message: `A found report "${foundItem.title}" at ${foundItem.location} matches your lost "${lostItem.title}".`,
          messageTa: `${foundItem.location} இடத்தில் கண்டெடுக்கப்பட்ட "${foundItem.title}" உங்கள் "${lostItem.title}" உடன் பொருந்துகிறது.`,
          type: 'match',
          relatedItemId: foundItem.id,
        },
        {
          userId: foundItem.reporterId,
          title: `Lost report matches your found item (${match.similarity_score}%)`,
          titleTa: `தொலைந்த பொருள் அறிக்கை பொருந்துகிறது (${match.similarity_score}%)`,
          message: `Your found "${foundItem.title}" matches a lost report "${lostItem.title}".`,
          messageTa: `நீங்கள் கண்டெடுத்த "${foundItem.title}" தொலைந்த பொருள் அறிக்கை "${lostItem.title}" உடன் பொருந்துகிறது.`,
          type: 'match',
          relatedItemId: lostItem.id,
        },
      ]);
    }
  }

  if (matchesCreated > 0 && newItem.status === 'Reported') {
    await db
      .update(items)
      .set({ status: 'Match Found', updatedAt: new Date() })
      .where(eq(items.id, newItem.id));

    await db.insert(recoveryHistory).values({
      itemId: newItem.id,
      actorUserId: newItem.reporterId,
      status: 'Match Found',
      note: `Smart matching engine identified ${matchesCreated} potential match(es).`,
    });
  }

  return matchesCreated;
}

 
     
export interface DuplicateCandidate {
  existingItemId: number;
  title: string;
  category: string;
  color: string;
  location: string;
  eventDate: string;
  status: string;
  similarityScore: number;
  matchedAttributes: string[];
  publicImageUrl: string;
}

export async function detectPotentialDuplicates(draft: {
  reportType: string;
  title: string;
  category: string;
  color: string;
  brand?: string;
  location: string;
  eventDate: string;
  description: string;
  excludeItemId?: number;
}): Promise<DuplicateCandidate[]> {
  const existing = await db
    .select()
    .from(items)
    .where(
      and(
        eq(items.reportType, draft.reportType),
        ne(items.status, 'Archived'),
      ),
    )
    .orderBy(desc(items.createdAt))
    .limit(50);

  const candidates: DuplicateCandidate[] = [];

  for (const item of existing) {
    if (draft.excludeItemId && item.id === draft.excludeItemId) continue;

    let score = 0;
    const matchedAttributes: string[] = [];

    if (item.category.toLowerCase() === draft.category.toLowerCase()) {
      score += 20;
      matchedAttributes.push(`Category (${item.category})`);
    }
    const titleSim = jaccardOverlap(tokenize(draft.title), tokenize(item.title));
    if (titleSim >= 0.35) {
      const pts = Math.round(titleSim * 35);
      score += pts;
      matchedAttributes.push(`Title similarity (${Math.round(titleSim * 100)}%)`);
    }
    if (normalizeColorFamily(draft.color) === normalizeColorFamily(item.color)) {
      score += 15;
      matchedAttributes.push(`Color (${item.color})`);
    }
    if (
      draft.brand &&
      item.brand &&
      draft.brand.trim().toLowerCase() === item.brand.trim().toLowerCase()
    ) {
      score += 10;
      matchedAttributes.push(`Brand (${item.brand})`);
    }
    if (item.location.toLowerCase() === draft.location.toLowerCase()) {
      score += 10;
      matchedAttributes.push(`Location (${item.location})`);
    }
    if (item.eventDate === draft.eventDate) {
      score += 10;
      matchedAttributes.push(`Same Date (${item.eventDate})`);
    }
    const descSim = jaccardOverlap(tokenize(draft.description), tokenize(item.description));
    if (descSim >= 0.25) {
      score += Math.min(10, Math.round(descSim * 20));
      matchedAttributes.push('Description wording');
    }

    const finalScore = Math.min(100, score);
    if (finalScore >= 50) {
      candidates.push({
        existingItemId: item.id,
        title: item.title,
        category: item.category,
        color: item.color,
        location: item.location,
        eventDate: item.eventDate,
        status: item.status,
        similarityScore: finalScore,
        matchedAttributes,
        publicImageUrl: item.publicImageUrl,
      });
    }
  }

  return candidates.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 5);
}

export async function recordDuplicateDetections(
  newItemId: number,
  duplicates: DuplicateCandidate[],
): Promise<void> {
  if (duplicates.length === 0) return;
  await db.insert(duplicateDetectionRecords).values(
    duplicates.map((d) => ({
      newItemId,
      existingItemId: d.existingItemId,
      similarityScore: d.similarityScore,
      matchedAttributes: d.matchedAttributes,
      userProceeded: true,
    })),
  );
}
