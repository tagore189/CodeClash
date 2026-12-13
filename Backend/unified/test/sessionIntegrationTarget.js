export function assertIsolatedSessionMongoTarget(uri) {
	let parsed;
	try {
		parsed = new URL(uri);
	} catch {
		throw new Error("Session integration tests require a valid isolated MongoDB URI");
	}

	if (
		parsed.protocol !== "mongodb:" ||
		parsed.hostname !== "127.0.0.1" ||
		parsed.port !== "27018" ||
		parsed.username ||
		parsed.password ||
		parsed.pathname !== "/" ||
		parsed.searchParams.get("replicaSet") !== "rs0"
	) {
		throw new Error("Session integration tests may connect only to the disposable 127.0.0.1:27018 replica set");
	}
}
