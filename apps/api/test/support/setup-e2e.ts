import { useTestDatabase } from './test-database.js';

useTestDatabase();
process.env.EMBEDDINGS_PROVIDER = 'fake';
