const MONGODB_URI = /^mongodb(?:\+srv)?:\/\/(?:([^:@/]*)(?::([^@/]*))?@)?([^/?]+)(?:\/([^?]*))?/;
const PLACEHOLDER = /^<.+>$/;

/**
 * Describes where a MongoDB connection string points without revealing its password.
 * Connection errors include it so a failing deployment can be compared with a working
 * configuration even when the secret itself cannot be inspected.
 * @param uri MongoDB connection string.
 * @returns User, host and database plus the password length, e.g.
 * `api@cluster0.mongodb.net/macrodetails (password: 16 characters)`. An unreplaced Atlas
 * placeholder such as `<db_password>` is reported as such.
 */
export function describeMongoUri(uri: string): string {
  const match = MONGODB_URI.exec(uri);
  if (!match) return 'not a mongodb:// or mongodb+srv:// connection string';

  const [, user, password, host, database] = match;
  const target = `${host}/${database || '(no database)'}`;
  if (user === undefined) return `${target} (no credentials)`;

  const decodedPassword = decodeURIComponent(password ?? '');
  const passwordNote = PLACEHOLDER.test(decodedPassword)
    ? `placeholder ${decodedPassword} not replaced`
    : `${decodedPassword.length} characters`;
  return `${decodeURIComponent(user)}@${target} (password: ${passwordNote})`;
}
