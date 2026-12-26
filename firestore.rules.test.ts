/**
 * Security Rules Specification & Verification Matrix for Zam Zam Pizza Slice.
 * Run with @firebase/rules-unit-testing against the Firestore emulator in CI.
 * Every case corresponds to an attack vector documented in security_spec.md.
 */

export interface RulesTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: 'none' | 'unverified' | 'customerA' | 'customerB' | 'admin';
  expectAllowed: boolean;
  reason: string;
}

export const DIRTY_DOZEN_CASES: RulesTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated order create is denied',
    operation: 'create',
    path: 'orders/ord_1',
    auth: 'none',
    expectAllowed: false,
    reason: 'Requires verified Google auth token.',
  },
  {
    id: 2,
    name: 'Unverified email order create is denied',
    operation: 'create',
    path: 'orders/ord_2',
    auth: 'unverified',
    expectAllowed: false,
    reason: 'isVerified() requires email_verified == true.',
  },
  {
    id: 3,
    name: 'Spoofed customerUid on order create is denied',
    operation: 'create',
    path: 'orders/ord_3',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'incoming().customerUid must equal request.auth.uid.',
  },
  {
    id: 4,
    name: 'Order created with delivered status is denied',
    operation: 'create',
    path: 'orders/ord_4',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'Initial status must be confirmed.',
  },
  {
    id: 5,
    name: 'Order created with mismatched total math is denied',
    operation: 'create',
    path: 'orders/ord_5',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'total must equal subtotal + deliveryFee - discount.',
  },
  {
    id: 6,
    name: 'Pickup order with positive deliveryFee is denied',
    operation: 'create',
    path: 'orders/ord_6',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'orderType == pickup forces deliveryFee == 0.',
  },
  {
    id: 7,
    name: 'Customer B reading Customer A order is denied',
    operation: 'get',
    path: 'orders/ord_a',
    auth: 'customerB',
    expectAllowed: false,
    reason: 'Only order owner or admin may read.',
  },
  {
    id: 8,
    name: 'Customer injecting role=admin into users/{uid} is denied',
    operation: 'update',
    path: 'users/customerA',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'hasOnly() blocks any role/isAdmin fields.',
  },
  {
    id: 9,
    name: 'Customer writing to admins/{uid} is denied',
    operation: 'create',
    path: 'admins/customerA',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'admins collection forbids all client writes.',
  },
  {
    id: 10,
    name: 'Customer modifying total/items on existing order is denied',
    operation: 'update',
    path: 'orders/ord_a',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'Financial fields and items are strictly immutable.',
  },
  {
    id: 11,
    name: 'Customer cancelling baking/delivered order is denied',
    operation: 'update',
    path: 'orders/ord_baking',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'Customer cancel allowed solely from confirmed state.',
  },
  {
    id: 12,
    name: 'Non-admin modifying menuItems or promos is denied',
    operation: 'update',
    path: 'menuItems/pz-chicken-fajita',
    auth: 'customerA',
    expectAllowed: false,
    reason: 'Menu and promo writes require isAdmin().',
  },
];
