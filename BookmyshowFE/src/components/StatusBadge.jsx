const STATUS_MAP = {
  CONFIRMED: { label: 'Confirmed', className: 'badge-success' },
  PENDING: { label: 'Payment Pending', className: 'badge-warning' },
  FAILED: { label: 'Payment Failed', className: 'badge-danger' },
  CANCELLED: { label: 'Cancelled', className: 'badge-neutral' },
  EXPIRED: { label: 'Expired', className: 'badge-neutral' },
  SUCCESS: { label: 'Paid', className: 'badge-success' },
  INITIATED: { label: 'Refund Initiated', className: 'badge-info' },
  PROCESSED: { label: 'Refund Processed', className: 'badge-success' },
  NOT_APPLICABLE: { label: 'No Refund', className: 'badge-neutral' },
};

export default function StatusBadge({ status }) {
  const info = STATUS_MAP[status] || { label: status || 'Unknown', className: 'badge-neutral' };
  return <span className={`badge ${info.className}`}>{info.label}</span>;
}
