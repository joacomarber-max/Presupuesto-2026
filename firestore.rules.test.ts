/**
 * Security rules test suite specification for the Dirty Dozen adversarial payloads.
 * Intended for execution with @firebase/rules-unit-testing against the Firebase Emulator.
 */
export const dirtyDozenPayloads = [
  { name: '01_unauthenticated_dataset_create', path: 'datasets/ds_2026', expected: 'PERMISSION_DENIED' },
  { name: '02_unverified_email_write', path: 'datasets/ds_2026', expected: 'PERMISSION_DENIED' },
  { name: '03_identity_spoofing_ownerId', path: 'datasets/ds_2026', expected: 'PERMISSION_DENIED' },
  { name: '04_privilege_escalation_create_admin', path: 'users/user_a', expected: 'PERMISSION_DENIED' },
  { name: '05_privilege_escalation_update_role', path: 'users/user_a', expected: 'PERMISSION_DENIED' },
  { name: '06_shadow_field_injection', path: 'datasets/ds_2026', expected: 'PERMISSION_DENIED' },
  { name: '07_resource_poisoning_invalid_id', path: 'datasets/invalid/../../id', expected: 'PERMISSION_DENIED' },
  { name: '08_unbounded_array_attack', path: 'datasets/ds_2026/rawChunks/chunk_0', expected: 'PERMISSION_DENIED' },
  { name: '09_orphaned_subcollection_write', path: 'datasets/missing_parent/rawChunks/chunk_0', expected: 'PERMISSION_DENIED' },
  { name: '10_cross_tenant_subcollection_hijack', path: 'datasets/ds_user_a/rawChunks/chunk_0', expected: 'PERMISSION_DENIED' },
  { name: '11_immutable_field_tampering', path: 'datasets/ds_2026', expected: 'PERMISSION_DENIED' },
  { name: '12_blanket_list_scraping', path: 'users', expected: 'PERMISSION_DENIED' },
] as const;
