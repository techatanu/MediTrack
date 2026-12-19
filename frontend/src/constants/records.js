import {
  Building2,
  FileText,
  FlaskConical,
  Folder,
  MessageSquareText,
  Pill,
  Receipt,
  ScanLine,
  Syringe,
} from 'lucide-react';

// `basic` types are the ones older servers accept.
export const RECORD_TYPES = [
  { value: 'Prescription', label: 'Prescription', icon: Pill, basic: true },
  { value: 'Lab', label: 'Lab report', icon: FlaskConical, basic: true },
  { value: 'Imaging', label: 'Imaging report', icon: ScanLine },
  { value: 'Discharge', label: 'Discharge summary', icon: Building2 },
  { value: 'Consultation', label: 'Consultation note', icon: MessageSquareText },
  { value: 'Vaccination', label: 'Vaccination', icon: Syringe },
  { value: 'Bill', label: 'Bill or insurance', icon: Receipt },
  { value: 'Other', label: 'Other', icon: Folder },
];

export const recordType = (value) =>
  RECORD_TYPES.find((t) => t.value === value) ?? { value, label: value, icon: FileText };

export const RELATIONSHIPS = [
  { value: 'parent', label: 'Parent' },
  { value: 'spouse', label: 'Spouse' },
  { value: 'child', label: 'Child' },
  { value: 'sibling', label: 'Sibling' },
  { value: 'other', label: 'Other' },
];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const MAX_PROFILES = 6;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_FILES = 'application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp';
