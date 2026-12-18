function safeErrorType(error) {
  const name = error?.name;
  return typeof name === "string" && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(name)
    ? name
    : "Error";
}

export function logSafeError(req, error, event = "request_failed") {
  console.error(JSON.stringify({
    event,
    requestId: req?.res?.locals?.requestId,
    method: typeof req?.method === "string" ? req.method.slice(0, 10) : undefined,
    errorType: safeErrorType(error),
  }));
}

export function respondWithInternalError(req, res, error, {
  message = "Request could not be completed.",
  clientErrorMessage = "Invalid request data.",
  status = 500,
  field = "message",
} = {}) {
  const isValidationError = error?.name === "ValidationError" || error?.name === "CastError";
  const responseStatus = isValidationError ? 400 : status;
  const responseMessage = isValidationError ? clientErrorMessage : message;
  logSafeError(req, error);
  return res.status(responseStatus).json({
    success: false,
    [field]: responseMessage,
    requestId: res.locals?.requestId,
  });
}
