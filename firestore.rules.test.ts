import assert from 'node:assert/strict';

/**
 * Security Rules Structural Verification Matrix
 * Documents expected outcomes for the 12 adversarial payloads defined in security_spec.md.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const dirtyDozenTestMatrix: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Order',
    collection: 'orders',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidOrder(data) -> data.keys().hasOnly([...])',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Order',
    collection: 'orders',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'orders create -> incoming().userId == request.auth.uid',
  },
  {
    id: 3,
    name: 'Status Shortcutting on Order Create',
    collection: 'orders',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'orders create -> incoming().status == "pending"',
  },
  {
    id: 4,
    name: 'Terminal State Mutation',
    collection: 'orders',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'orders update -> existing().status == "pending"',
  },
  {
    id: 5,
    name: 'Non-Admin Book Creation',
    collection: 'books',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'books create -> isAdmin()',
  },
  {
    id: 6,
    name: 'Non-Admin Pickup Point Tampering',
    collection: 'pickupPoints',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'pickupPoints update -> isAdmin()',
  },
  {
    id: 7,
    name: 'PII Cross-User Read',
    collection: 'userLocations',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'userLocations get -> isOwner(userId) || isAdmin()',
  },
  {
    id: 8,
    name: 'Blanket Order List Scraping',
    collection: 'orders',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'orders list -> isAdmin() || resource.data.userId == request.auth.uid',
  },
  {
    id: 9,
    name: 'Resource Exhaustion / ID Poisoning',
    collection: 'orders',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(orderId) -> id.size() <= 128 && id.matches("^[a-zA-Z0-9_\\\\-]+$")',
  },
  {
    id: 10,
    name: 'Email Spoofing Without Verification',
    collection: 'books',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerified() -> request.auth.token.email_verified == true',
  },
  {
    id: 11,
    name: 'Timestamp Forgery',
    collection: 'orders',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'orders create -> incoming().createdAt == request.time',
  },
  {
    id: 12,
    name: 'Self-Promotion to Admin',
    collection: 'admins',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'admins create -> isPrimaryAdmin()',
  },
];

assert.equal(dirtyDozenTestMatrix.length, 12);
