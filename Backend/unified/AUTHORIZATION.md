# Unified backend authorization

## Roles and public signup

Public password signup and new OAuth accounts create `participant` users. Participants can request access on the Host page. Only the designated super admin may approve. Protected requests validate the bearer token and reload the user from MongoDB, so the current database role—not a browser value or JWT role claim—controls access.

## Host provisioning

Set SUPER_ADMIN_USER_ID in the backend environment to the exact MongoDB ObjectId of the verified active Google-linked host who owns the deployment. Leave it unset to disable administration. The owner signs in and opens /admin. This capability is separate from the contest role. New hosts do not inherit it.

Use Host requests to approve or decline an application, or Users to grant or revoke a role after verifying the account. Verify local account ownership independently because password signup does not check mailbox ownership. Suspensions block access until restored. Revocation and suspension invalidate sessions and disconnect local sockets. Successful administrative changes and their activity records are committed together and require a MongoDB replica set. Administrators cannot change their own access. Review Activity for the actor, target and time.

For initial provisioning only, an operator must verify the owner. Do not provision hosts from a public API, signup form, email parameter, or client-supplied role. After an operator verifies the account and approves access, use a restricted MongoDB administration session and the exact database selected for the deployment:

```javascript
db.users.updateOne(
  { _id: ObjectId("<verified-user-object-id>"), role: "participant" },
  { $set: { role: "host" } }
)
```

Confirm that exactly one document matched and changed, then verify the account’s role using the same restricted operator session. If the filter matches zero documents, stop and investigate rather than broadening the update. Never place database credentials in source code or a command transcript.

Existing host accounts are not automatically demoted. Operators should verify and preserve legitimate host roles during deployment. Do not use this procedure to alter roles in bulk.

## Resource access

- Public challenge discovery remains available.
- Challenge mutations and contact-message listing require a database-verified host.
- Hosts can edit and delete only challenges they own. Unowned legacy challenges remain publicly visible but cannot be edited or deleted until an operator assigns an owner.
- Participants can create and list only their own submissions. Hosts can review and grade submissions only for challenges they own.
- Deadline reassignment is limited to challenges owned by the authenticated host.
- Profile writes use the authenticated user; private profiles are not returned by public profile lookup.
- Product Arena public discovery returns published challenges only. Host challenge operations are scoped to the database-verified host, and challenge creator ownership is assigned by the server.
- Product Arena enrollment is participant-only, scoped to the authenticated participant, and limited to published challenges. A unique challenge/participant index prevents duplicate enrollment.
- Product Arena enrollment and challenge archiving use MongoDB transactions and therefore require a replica set or `mongos`; the API fails safely when transaction support is unavailable.
- The Socket.IO editor events are not covered by this HTTP authorization layer and remain a separate security task.
