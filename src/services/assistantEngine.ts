import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { desc, notInArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { approvedHandoverLocations, items } from '../db/schema.ts';

interface ExtractedEntities {
  intent: 'search_lost' | 'search_found' | 'how_to_report' | 'how_to_claim' | 'general';
  itemName: string;
  category: string;
  color: string;
  location: string;
  dateHint: string;
  keywords: string[];
  replyLanguage: 'en' | 'ta';
}

const KNOWN_CATEGORIES = [
  'Electronics',
  'ID Cards & Documents',
  'Wallets & Keys',
  'Books & Notes',
  'Accessories',
  'Bags & Bottles',
  'Other',
];

function heuristicExtract(message: string, lang: 'en' | 'ta'): ExtractedEntities {
  const lower = message.toLowerCase();
  const isTamil = lang === 'ta' || /[\u0B80-\u0BFF]/.test(message);

  let intent: ExtractedEntities['intent'] = 'search_found';
  if (lower.includes('claim') || lower.includes('verify') || lower.includes('உரிமை')) {
    intent = 'how_to_claim';
  } else if (lower.includes('how to report') || lower.includes('register') || lower.includes('புகார்')) {
    intent = 'how_to_report';
  } else if (lower.includes('found') || lower.includes('picked') || lower.includes('கிடைத்த')) {
    intent = 'search_lost';
  }

  let category = '';
  if (/laptop|phone|charger|earbuds|headphone|tablet|watch|calculator|மடிக்கணினி|தொலைபேசி/.test(lower)) {
    category = 'Electronics';
  } else if (/id|card|badge|passport|license|certificate|அடையாள/.test(lower)) {
    category = 'ID Cards & Documents';
  } else if (/wallet|purse|key|keychain|பணப்பை|சாவி/.test(lower)) {
    category = 'Wallets & Keys';
  } else if (/book|notebook|notes|folder|file|புத்தகம்/.test(lower)) {
    category = 'Books & Notes';
  } else if (/bag|backpack|bottle|flask|umbrella|பை|குடுவை/.test(lower)) {
    category = 'Bags & Bottles';
  } else if (/glasses|spectacles|ring|watch|cap|கண்ணாடி/.test(lower)) {
    category = 'Accessories';
  }

  const colors = ['black', 'charcoal', 'blue', 'navy', 'silver', 'white', 'red', 'green', 'brown', 'gold', 'purple'];
  const color = colors.find((c) => lower.includes(c)) ?? '';

  const locations = ['library', 'cafeteria', 'canteen', 'auditorium', 'lab', 'hostel', 'block', 'parking', 'ground', 'office'];
  const location = locations.find((l) => lower.includes(l)) ?? '';

  const keywords = lower
    .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['lost', 'found', 'help', 'where', 'please', 'near', 'the', 'with', 'have'].includes(w));

  return {
    intent,
    itemName: keywords[0] ?? '',
    category,
    color,
    location,
    dateHint: '',
    keywords,
    replyLanguage: isTamil ? 'ta' : 'en',
  };
}

async function extractWithGemini(
  message: string,
  lang: 'en' | 'ta',
): Promise<ExtractedEntities | null> {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) return null;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this CampusFind Lost & Found user message and extract structured item details: "${message}". Preferred language: ${lang}.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Extract lost/found item attributes accurately. Valid categories: Electronics, ID Cards & Documents, Wallets & Keys, Books & Notes, Accessories, Bags & Bottles, Other. Detect if message is Tamil or English.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: {
              type: Type.STRING,
              description: 'One of search_lost, search_found, how_to_report, how_to_claim, general',
            },
            itemName: { type: Type.STRING },
            category: { type: Type.STRING },
            color: { type: Type.STRING },
            location: { type: Type.STRING },
            dateHint: { type: Type.STRING },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            replyLanguage: { type: Type.STRING, description: 'en or ta' },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ExtractedEntities>;
    return {
      intent: (parsed.intent as ExtractedEntities['intent']) || 'search_found',
      itemName: parsed.itemName ?? '',
      category: KNOWN_CATEGORIES.includes(parsed.category ?? '') ? (parsed.category ?? '') : '',
      color: parsed.color ?? '',
      location: parsed.location ?? '',
      dateHint: parsed.dateHint ?? '',
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      replyLanguage: parsed.replyLanguage === 'ta' || lang === 'ta' ? 'ta' : 'en',
    };
  } catch (err) {
    console.warn('Gemini extraction fallback triggered:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function handleAssistantMessage(params: {
  message: string;
  language: 'en' | 'ta';
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}) {
  const { message, language, history = [] } = params;
  const extracted =
    (await extractWithGemini(message, language)) ?? heuristicExtract(message, language);

  const activeItems = await db
    .select()
    .from(items)
    .where(notInArray(items.status, ['Archived']))
    .orderBy(desc(items.createdAt))
    .limit(60);

  const targetType = extracted.intent === 'search_lost' ? 'lost' : 'found';

  const scored = activeItems
    .map((item) => {
      let score = 0;
      const reasons: string[] = [];
      const hay = `${item.title} ${item.category} ${item.color} ${item.brand} ${item.location} ${item.description}`.toLowerCase();

      if (item.reportType === targetType) score += 10;
      if (extracted.category && item.category.toLowerCase() === extracted.category.toLowerCase()) {
        score += 30;
        reasons.push(extracted.replyLanguage === 'ta' ? `வகை: ${item.category}` : `Category: ${item.category}`);
      }
      if (extracted.color && item.color.toLowerCase().includes(extracted.color.toLowerCase())) {
        score += 20;
        reasons.push(extracted.replyLanguage === 'ta' ? `நிறம்: ${item.color}` : `Color: ${item.color}`);
      }
      if (extracted.location && item.location.toLowerCase().includes(extracted.location.toLowerCase())) {
        score += 20;
        reasons.push(extracted.replyLanguage === 'ta' ? `இடம்: ${item.location}` : `Location: ${item.location}`);
      }
      for (const kw of extracted.keywords) {
        if (kw.length >= 2 && hay.includes(kw.toLowerCase())) {
          score += 15;
          reasons.push(`"${kw}"`);
        }
      }

      return { item, score, reasons: Array.from(new Set(reasons)) };
    })
    .filter((entry) => entry.score >= 25)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const safeLocations = await db.select().from(approvedHandoverLocations).limit(3);

  const isTamil = extracted.replyLanguage === 'ta';
  let replyText = '';

  const apiKey = process.env['GEMINI_API_KEY'];
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const contextSummary = scored
        .map(
          (s) =>
            `[ID #${s.item.id}] (${s.item.reportType.toUpperCase()}) ${s.item.title} | Category: ${s.item.category} | Color: ${s.item.color} | Location: ${s.item.location} | Date: ${s.item.eventDate} | Status: ${s.item.status} | Match reasons: ${s.reasons.join(', ')}`,
        )
        .join('\n');

      const recentHistory = history
        .slice(-4)
        .map((h) => `${h.role === 'user' ? 'Student' : 'Assistant'}: ${h.text}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Conversation history:\n${recentHistory || 'None'}\n\nCurrent user message: "${message}"\n\nReal PostgreSQL records found (${scored.length}):\n${contextSummary || 'No direct database match found.'}\n\nSafe Handover Desks: ${safeLocations.map((l) => `${l.name} (${l.building})`).join(', ')}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are the CampusFind Recovery Assistant. Reply in ${
            isTamil ? 'Tamil (தமிழ்)' : 'clear, helpful English'
          }. ONLY reference the real PostgreSQL records provided above—never invent fake items or fake scores. If matching items exist, explain why they match and guide the user to open the item page and submit an ownership claim. If no items match, guide them clearly to submit a Lost/Found report with Voice Reporting or Privacy Shield.`,
        },
      });
      replyText = (response.text ?? '').trim();
    } catch {
      replyText = '';
    }
  }

  if (!replyText) {
    if (extracted.intent === 'how_to_claim') {
      replyText = isTamil
        ? 'ஒரு பொருளுக்கு உரிமை கோர, பொருள் விவரப் பக்கத்தைத் திறந்து "உரிமை கோரு" பொத்தானை அழுத்தி, அடையாள ஆதாரத்தை சமர்ப்பிக்கவும். பணியாளர் சரிபார்த்த பிறகு பாதுகாப்பான ஒப்படைப்பு குறியீடு வழங்கப்படும்.'
        : 'To claim an item, open the matching item details page, select "Submit Ownership Claim", and enter private identifying proof (serial number, stickers, or hidden marks). Once campus staff verifies your claim, you receive a time-limited handover code for an approved campus desk.';
    } else if (extracted.intent === 'how_to_report') {
      replyText = isTamil
        ? 'தொலைந்த அல்லது கண்டெடுக்கப்பட்ட பொருளைப் புகாரளிக்க, வழிசெலுத்தல் பட்டியில் உள்ள "Report Lost" அல்லது "Report Found" பக்கத்திற்குச் செல்லவும். நீங்கள் குரல் மூலம் (Voice) அல்லது கைமுறையாக விவரங்களை உள்ளிடலாம்.'
        : 'You can file a report from the Report Lost or Report Found workspace. Use Voice Reporting in English or Tamil to auto-fill fields, apply Privacy Shield masking on sensitive photos, and our system will automatically check for duplicates and smart matches.';
    } else if (scored.length > 0) {
      replyText = isTamil
        ? `உங்கள் விளக்கத்துடன் பொருந்தும் ${scored.length} பதிவு(கள்) தரவுத்தளத்தில் கிடைத்துள்ளன. கீழே உள்ள பொருட்களைப் பார்வையிட்டு உரிமை கோரலாம்.`
        : `I searched the live CampusFind PostgreSQL database and found ${scored.length} relevant item record(s) matching your description. Review the cards below to verify details or submit a claim.`;
    } else {
      replyText = isTamil
        ? 'உங்கள் விளக்கத்துடன் நேரடியாக பொருந்தும் பதிவு தற்போது தரவுத்தளத்தில் இல்லை. உடனடியாக "Report Lost" மூலம் பதிவு செய்யுங்கள்—புதிய பொருள் கிடைத்தவுடன் தானியங்கி எச்சரிக்கை அனுப்பப்படும்.'
        : 'No active database records match that exact description yet. I recommend filing a Lost Item report now so our Smart Matching Engine monitors new found items and alerts you automatically.';
    }
  }

  return {
    reply: replyText,
    language: extracted.replyLanguage,
    extractedEntities: {
      itemName: extracted.itemName,
      category: extracted.category,
      color: extracted.color,
      location: extracted.location,
    },
    suggestions: scored.map((s) => ({
      id: s.item.id,
      reportType: s.item.reportType,
      title: s.item.title,
      category: s.item.category,
      color: s.item.color,
      location: s.item.location,
      eventDate: s.item.eventDate,
      status: s.item.status,
      publicImageUrl: s.item.publicImageUrl,
      matchReasons: s.reasons,
    })),
    recommendedDesks: safeLocations,
  };
}
