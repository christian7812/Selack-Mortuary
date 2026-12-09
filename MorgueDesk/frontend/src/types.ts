export type User = {
  id: string;
  name: string;
  email: string;
  role: "Administrator" | "Staff";
};

export type Facility = {
  name: string;
  logo: string | null;
};

export type LoginSlide = {
  id: number;
  imagePath: string;
  altText: string;
  label?: string;
  title?: string;
  description?: string;
};

export type DeceasedSummary = {
  id: number;
  mortuaryId: string;
  fullName: string;
  gender: string;
  dateOfDeath: string;
  admissionAt: string;
  status: "Stored" | "Released";
};

export type StorageAssignmentSummary = {
  id: number;
  category: "VIP" | "Standard";
  assignedBy: string;
  assignedAt: string;
  releasedAt: string | null;
};

export type ReleaseSummary = {
  id: number;
  deceasedId?: number;
  collectorName: string;
  relationship: string;
  phone: string;
  requestedAt: string;
  notes: string | null;
  status: string;
  completedAt: string | null;
  daysInCare: number | null;
  createdAt: string;
};

export type DocumentSummary = {
  id: number;
  releaseId: number | null;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
};

export type DeceasedDetail = DeceasedSummary & {
  age: number | null;
  causeOfDeath: string | null;
  broughtBy: string | null;
  referringInstitution: string | null;
  receivedBy: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  daysInCare: number | null;
  documents: DocumentSummary[];
  assignments: StorageAssignmentSummary[];
  releases: ReleaseSummary[];
};

export type DashboardData = {
  totals: {
    deceased: number;
    admissions: number;
    stored: number;
    released: number;
  };
  storage: {
    vip: number;
    standard: number;
  };
  recent: Array<{
    id: number;
    mortuaryId: string;
    fullName: string;
    admissionAt: string;
    status: string;
  }>;
  activity: Array<{
    id: number;
    action: string;
    entity: string;
    entityId: string | null;
    createdAt: string;
  }>;
};

export type StorageOverview = {
  current: Array<{
    assignment: {
      id: number;
      deceasedId: number;
      category: "VIP" | "Standard";
      assignedAt: string;
      releasedAt: string | null;
    };
    deceased: {
      id: number;
      mortuaryId: string;
      fullName: string;
    };
  }>;
  history: Array<{
    id: number;
    category: "VIP" | "Standard";
    assignedAt: string;
    releasedAt: string | null;
    mortuaryId: string;
  }>;
};

export type ReleaseRow = {
  release: ReleaseSummary;
  person: {
    id: number;
    fullName: string;
    mortuaryId: string;
  };
  requester: string | null;
};

export type DocumentRow = {
  document: {
    id: number;
    originalName: string;
    mimeType: string;
    createdAt: string;
  };
  mortuaryId: string;
  personName: string;
};

export type ReportData = {
  from: string;
  to: string;
  facilityName: string;
  admissions: number;
  stored: number;
  released: number;
  vipAssignments: number;
  standardAssignments: number;
  completedReleases: number;
  records: Array<{
    mortuaryId: string;
    fullName: string;
    gender: string;
    age: number | null;
    dateOfDeath: string;
    admissionAt: string;
    status: string;
  }>;
};

export type Employee = {
  id: string;
  name: string;
  email: string;
  role: "Administrator" | "Staff";
  active: boolean;
  createdAt: string;
};

export type AuditRow = {
  log: {
    id: number;
    action: string;
    entity: string;
    entityId: string | null;
    createdAt: string;
  };
  employee: string | null;
};

export type Item = Record<string, unknown>;
