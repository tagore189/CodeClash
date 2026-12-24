# CodeClash

[Open the hosted demo](https://codeclash-stage-189-yco2.onrender.com/) · [Browse the demo branch](https://github.com/tagore189/CodeClash-Personal/tree/fix/v2-release-audit)

CodeClash lets developers compete by building web pages. A participant reads a brief, edits HTML, CSS and JavaScript, checks the result in a live preview and submits the project. Hosts review entries and publish scores to a leaderboard.

## Try a private battle

Sign in to the hosted demo as a participant, open the 1v1 arena and create a room. Send the room code to a second participant. When they join, both players get the same task. Compare the results after the round or start a rematch.

The hosted demo runs the **fix/v2-release-audit** branch. It includes private battles, surprise challenges and the personal performance dashboard. **main** contains the earlier contest platform. Use the demo branch to work on the newer features.

## How the pieces fit together

| Component | Responsibility |
| --- | --- |
| [React and Vite](linking/CodeClash) | Challenge browser, editor, submission forms and host review screens |
| [Express and Socket.IO](Backend/unified) | HTTP routes, participant sessions, authorization and live contest events |
| MongoDB and Mongoose | Accounts, challenges, submissions and scores |
| [Preview runner](https://github.com/tagore189/CodeClash-Personal/tree/fix/v2-release-audit/preview-runner) | Separate preview origin for the hosted editor |

## Run the core platform from main

Use Node.js 24, npm and a local MongoDB instance. From a checkout of main, install the two workspace dependencies and create a local backend configuration.

```sh
npm ci --prefix Backend/unified
npm ci --prefix linking/CodeClash
cp Backend/unified/.env.example Backend/unified/.env
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Set `JWT_SECRET` in the local file to the generated value. Use `NODE_ENV=development`, `MONGO_URI=mongodb://127.0.0.1:27017/codeclash_dev`, `PORT=5000` and `CORS_ORIGINS=http://localhost:5173`. Keep the file private. Leave OAuth settings empty unless you have configured a provider.

Start each process in its own terminal from the repository root.

```sh
npm run dev --prefix Backend/unified
```

```sh
npm run dev --prefix linking/CodeClash
```

Open [the frontend](http://localhost:5173). Vite forwards API and socket traffic to port 5000. New accounts start as participants. See the [authorization guide](Backend/unified/AUTHORIZATION.md) for role management.

## Check your changes

Run these commands from the root in a POSIX shell on main.

```sh
(cd Backend/unified && NODE_ENV=test node --test test/*.test.js)
(cd linking/CodeClash && node --test test/*.test.js)
npm run build --prefix linking/CodeClash
```

For the hosted version, use the [staging guide](https://github.com/tagore189/CodeClash-Personal/blob/fix/v2-release-audit/STAGING.md) and [deployment notes](https://github.com/tagore189/CodeClash-Personal/blob/fix/v2-release-audit/DEPLOYMENT.md). Its database integration tests require an isolated replica set.
