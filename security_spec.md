# Security Specification — Pacific Packaging Rate Calculator & Accounts (Multi-User RBAC)

## 1. Data Invariants

1. **Verified Identity Required**: Every read and write across all collections requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Authoritative Access Control (`/teamMembers/{memberEmail}`)**:
   - The bootstrapped super-admin email (`oli.ahad.315@gmail.com`, verified via `email_verified == true`) always has full admin privileges and cannot be locked out or removed.
   - Other team members must exist at `/teamMembers/{request.auth.token.email.lower()}` with `active == true`.
   - Each member document contains strictly bounded `permissions` map with 8 boolean keys: `rateCalculator`, `sales`, `purchase`, `customers`, `suppliers`, `invoices`, `profitLoss`, `canDelete`.
   - Non-admin users can only `get` their own `/teamMembers/{email}` document to load their permissions; they can never `list`, `create`, `update`, or `delete` `teamMembers`.
3. **Immutable Ownership & Timestamps**:
   - On `create`, `ownerId` (or `createdBy` on `teamMembers`) must equal `request.auth.uid`, and `createdAt == request.time`, `updatedAt == request.time`.
   - On `update`, `ownerId` (`createdBy`) and `createdAt` remain unchanged, and `updatedAt == request.time`.
4. **Section-Level RBAC Enforcement**:
   - `customers`: Read by `customers | sales | invoices | admin`; Create/Update by `customers | admin`; Delete by `(customers & canDelete) | admin`.
   - `purchaseParties`: Read by `suppliers | purchase | admin`; Create/Update by `suppliers | admin`; Delete by `(suppliers & canDelete) | admin`.
   - `purchaseTransactions`: Read by `purchase | suppliers | profitLoss | admin`; Create/Update by `purchase | suppliers | admin`; Delete by `((purchase | suppliers) & canDelete) | admin`.
   - `sales`: Read by `sales | profitLoss | admin`; Create/Update by `sales | admin`; Delete by `(sales & canDelete) | admin`.
   - `customerPayments`: Read by `customers | sales | profitLoss | admin`; Create/Update by `customers | admin`; Delete by `(customers & canDelete) | admin`.
   - `invoices`: Read/Create/Update by `invoices | admin`; Delete by `(invoices & canDelete) | admin`.
5. **Terminal State Locking**: Paid `sales` and paid `invoices` cannot be modified except by an admin override.
6. **Strict Schema & Bounds**: Every document enforces `hasAll` / `hasOnly` on create, `isValid[Entity]` on create and update, `affectedKeys().hasOnly(...)` on update, size limits on every string, bounded numbers, and `isValidId` on path variables.

## 2. Adversarial "Dirty Dozen" Scenarios

1. Unverified token spoofing `email: 'oli.ahad.315@gmail.com'` with `email_verified: false` → DENIED.
2. Non-admin trying to `list` or read another user's `/teamMembers/{otherEmail}` → DENIED.
3. Non-admin trying to self-grant `isAdmin: true` or flip `permissions.profitLoss: true` → DENIED.
4. Disabled member (`active: false`) attempting any read/write on `sales` or `customers` → DENIED.
5. Member with `sales: true` & `canDelete: false` attempting `delete` on `/sales/{id}` → DENIED.
6. Member with `sales: true` & `customers: false` attempting `create` on `/customers/{id}` → DENIED.
7. Member with `sales: true` & `invoices: false` attempting `list` on `/invoices` → DENIED.
8. Injecting a ghost field (e.g. `isVerified: true`) into `/teamMembers` or `/sales` → DENIED.
9. Updating `sales` with `status == 'paid'` as a non-admin → DENIED.
10. Injecting `ownerId: 'victim_uid'` on `create` → DENIED.
11. Injecting client-forged `createdAt` or `updatedAt` != `request.time` → DENIED.
12. Deleting the super-admin record or disabling self as a non-admin → DENIED.
