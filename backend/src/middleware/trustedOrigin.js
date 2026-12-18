import { isAllowedOrigin } from '../config/origins.js';
import HttpError from '../utils/httpError.js';

// CSRF protection for routes that set or read the refresh cookie, on top of SameSite=Strict.
// Browsers always send Origin on POST; a request without one (curl, tests) isn't from a
// browser, so it carries no victim's cookies.
const trustedOrigin = (req, res, next) => {
  const origin = req.get('Origin');
  if (origin && !isAllowedOrigin(origin)) throw new HttpError(403, 'Request origin not allowed');
  next();
};

export default trustedOrigin;
