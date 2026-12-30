export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'The requested resource was not found.' });
}

export function errorHandler(err, _req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  if (err?.name === 'ZodError') {
    const fieldErrors = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return res.status(400).json({
      error: err.issues[0]?.message || 'Validation failed.',
      fieldErrors,
    });
  }

  const status = err?.statusCode || err?.status || 500;
  const message =
    status >= 500
      ? 'Something went wrong on the server. Please try again.'
      : err.message || 'Request failed.';

  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[API Error]', err.message);
  }
  res.status(status).json({ error: message });
}
