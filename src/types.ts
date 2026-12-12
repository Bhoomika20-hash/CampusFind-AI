export type Language = 'en' | 'ta';

export type UserRole = 'student' | 'staff' | 'admin';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  studentId: string | null;
  department: string;
  phone: string;
  role: UserRole;
  preferredLang: Language;
  recoveryPoints: number;
  badges: string[];
  createdAt: string;
}

export interface ItemFingerprint {
  fingerprintCode: string;
  brand: string;
  color: string;
  stickers: string;
  patterns: string;
  uniqueMarks: string;
  qrTargetPath: string;
}

export interface CampusItem {
  id: number;
  reporterId: number;
  reportType: 'lost' | 'found';
  title: string;
  category: string;
  color: string;
  brand: string;
  location: string;
  eventDate: string;
  description: string;
  identifyingFeatures: string;
  status: string;
  publicImageUrl: string;
  originalImageUrl: string;
  hasPrivacyMask: boolean;
  reportedViaVoice: boolean;
  language: Language;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  canViewSensitive: boolean;
  fingerprint: ItemFingerprint | null;
}

export interface SmartMatchItem {
  matchId: number;
  confidenceScore: number;
  matchReasons: string[];
  status: string;
  otherItem: CampusItem;
}

export interface HandoverLocation {
  id: number;
  name: string;
  nameTa: string;
  building: string;
  deskHours: string;
  instructions: string;
  securityLevel: string;
  isActive: boolean;
}

export interface ClaimRecord {
  id: number;
  itemId: number;
  claimantId: number;
  claimant: {
    id?: number;
    fullName: string;
    department: string;
    studentId: string | null;
  };
  ownershipProof: string;
  identifyingDetails: string;
  status: string;
  staffNotes: string;
  disputeReason: string;
  handoverLocation: HandoverLocation | null;
  handoverCodePreview: string;
  handoverCodeExpiresAt: string | null;
  handoverConfirmation: {
    id: number;
    ownerConfirmed: boolean;
    ownerConfirmedAt: string | null;
    staffOrFinderConfirmed: boolean;
    staffOrFinderConfirmedAt: string | null;
    codeValidatedAt: string | null;
    completedAt: string | null;
  } | null;
  createdAt: string;
  item: CampusItem;
}

export interface RecoveryHistoryEntry {
  id: number;
  itemId: number;
  claimId: number | null;
  status: string;
  note: string;
  createdAt: string;
  itemTitle?: string;
  reportType?: string;
  category?: string;
  location?: string;
}

export interface NotificationRecord {
  id: number;
  title: string;
  titleTa: string;
  message: string;
  messageTa: string;
  type: string;
  relatedItemId: number | null;
  isRead: boolean;
  createdAt: string;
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
