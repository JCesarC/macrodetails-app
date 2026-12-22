import { useTestDatabase } from './test-database.js';

useTestDatabase();
process.env.EMBEDDINGS_PROVIDER = 'fake';
process.env.CONCIERGE_ENABLED = 'true';
process.env.CONCIERGE_PROVIDER = 'fake';
