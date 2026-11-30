/**
 * Security Rules Specification Verification Suite
 * Tests the "Dirty Dozen" adversarial payloads against firestore.rules expectations.
 */
export const dirtyDozenSecurityCases = [
  {
    name: 'Unauthenticated create on planets',
    operation: 'create',
    path: '/planets/p1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Non-admin authenticated create on projects',
    operation: 'create',
    path: '/projects/pr1',
    auth: { uid: 'user-99', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unverified admin email spoof on settings/general',
    operation: 'update',
    path: '/settings/general',
    auth: { uid: 'spoof-uid', email: 'jafar@admin.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Shadow ghost field injection on planet create',
    operation: 'create',
    path: '/planets/p2',
    auth: { uid: 'admin-1', email: 'hsenmhmd1022@gmail.com', email_verified: true },
    payload: { isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unauthenticated read of hidden planet',
    operation: 'get',
    path: '/planets/hidden1',
    auth: null,
    resource: { visible: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unauthenticated read of draft project',
    operation: 'get',
    path: '/projects/draft1',
    auth: null,
    resource: { published: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Invalid document ID poisoning',
    operation: 'create',
    path: '/planets/invalid$id..123',
    auth: { uid: 'admin-1', email: 'hsenmhmd1022@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Oversized technology array (>30 items)',
    operation: 'create',
    path: '/projects/pr2',
    auth: { uid: 'admin-1', email: 'hsenmhmd1022@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/skills/s1',
    auth: { uid: 'admin-1', email: 'hsenmhmd1022@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Immutable createdAt mutation on update',
    operation: 'update',
    path: '/experience/e1',
    auth: { uid: 'admin-1', email: 'hsenmhmd1022@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Self-assigned admin escalation',
    operation: 'create',
    path: '/admins/attacker-uid',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Type poisoning on planet update',
    operation: 'update',
    path: '/planets/p1',
    auth: { uid: 'admin-1', email: 'hsenmhmd1022@gmail.com', email_verified: true },
    payload: { orbitRadius: 'large' },
    expected: 'PERMISSION_DENIED',
  },
] as const;
