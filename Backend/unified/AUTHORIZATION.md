# Unified backend authorization

## Roles and public signup

Public password signup and new OAuth accounts create `participant` users. The API does not provide a host-request or host-promotion endpoint. Protected requests validate the bearer token and reload the user from MongoDB, so the current database role—not a browser value or JWT role claim—controls access.

## Host provisioning

Host privileges require an out-of-band operator decision. Do not provision hosts from a public API, signup form, email parameter, or client-supplied role. After an operator verifies the account and approves access, use a restricted MongoDB administration session and the exact database selected for the deployment:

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
