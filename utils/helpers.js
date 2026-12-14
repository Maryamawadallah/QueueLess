// Small shared helpers.
const { httpError } = require('../services/authService');

function requireFields(body, fields) {
  for (const field of fields) {
    if (body[field] === undefined || body[field] === null || String(body[field]).trim() === '') {
      throw httpError(400, `Missing required field: ${field}`);
    }
  }
}

const ACTIVE_STATUSES = ['waiting', 'arrived', 'late', 'called', 'serving'];
const isActive = (entry) => ACTIVE_STATUSES.includes(entry.status);

module.exports = { requireFields, ACTIVE_STATUSES, isActive };
