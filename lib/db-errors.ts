/**
 * Turns Postgres error codes into messages a user understands.
 * The database is the final guard for these rules (unique names, links between
 * rows, permissions); this only changes how the refusal is worded.
 *
 * Common codes: 23505 unique violation · 23503 foreign key violation ·
 * 23514 check violation · 42501 permission denied (RLS / privileges).
 */
export function friendlyDbError(
  error: { code?: string; message: string },
  messages: { unique?: string; foreignKey?: string; check?: string } = {},
): string {
  switch (error.code) {
    case "23505":
      return messages.unique ?? "This already exists.";
    case "23503":
      return messages.foreignKey ?? "This is still linked to other records.";
    case "23514":
      return messages.check ?? "Some values are not allowed.";
    case "42501":
      return "You don't have permission to do this.";
    case "P0001":
      return error.message; // our own trigger messages are already readable
    default:
      return error.message;
  }
}
