// Notifications Module: simple in-app notifications stored in the
// notifications table. No SMS / WhatsApp / paid services.
const store = require('./store');

async function notify(customerId, queueEntryId, type, message) {
  if (!customerId) return null;
  return store.insert('notifications', {
    customer_id: customerId,
    queue_entry_id: queueEntryId || null,
    type, message, is_read: false,
  });
}

async function listForCustomer(customerId) {
  const rows = await store.list('notifications', { customer_id: customerId });
  return rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

module.exports = { notify, listForCustomer };
