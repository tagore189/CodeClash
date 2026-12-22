// Connection status indicator for the Socket.IO challenge room.
export function ConnectionStatus({ isConnected }) {
  return (
    <span className={`cc-connection-status ${isConnected ? "connected" : "disconnected"}`} aria-live="polite">
      <span className="cc-dot" aria-hidden="true" />
      {isConnected ? "Connected" : "Disconnected"}
    </span>
  );
}
