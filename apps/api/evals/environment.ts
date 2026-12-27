const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const DEFAULT_BUDGET_USD = '0.5';

/**
 * Settings of an eval run, derived from the environment. The run wipes its
 * database, so it only accepts a local MongoDB and renames the database to
 * `<name>-evals`. The daily budget of the concierge caps what a run spends.
 * @throws {Error} When the database is not local or the real model has no key.
 */
export function evalEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  const uri = env.MONGODB_URI ?? '';
  const match = /^mongodb:\/\/(?:[^@/]*@)?([^/:,?]+)(?::\d+)?\/([^?]*)(\?.*)?$/.exec(uri);
  if (!match || !LOCAL_HOSTS.includes(match[1]!)) {
    throw new Error('Evals wipe their database: set MONGODB_URI to a local MongoDB with a name');
  }

  const provider = env.CONCIERGE_PROVIDER || 'anthropic';
  if (provider === 'anthropic' && !env.ANTHROPIC_API_KEY) {
    throw new Error('Set ANTHROPIC_API_KEY, or CONCIERGE_PROVIDER=fake for a dry run');
  }

  const [, , database, query = ''] = match;
  const base = uri.slice(0, uri.length - database!.length - query.length);
  const name = (database || 'macrodetails').replace(/-(test|evals)$/, '');

  return {
    MONGODB_URI: `${base}${name}-evals${query}`,
    CONCIERGE_ENABLED: 'true',
    CONCIERGE_PROVIDER: provider,
    CONCIERGE_DAILY_BUDGET_USD: env.EVALS_BUDGET_USD || DEFAULT_BUDGET_USD,
    EMBEDDINGS_PROVIDER: env.VOYAGE_API_KEY ? 'voyage' : 'fake',
  };
}
