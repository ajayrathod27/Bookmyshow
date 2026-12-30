import { openDatabase } from './database.js';
import { seedDatabase } from './seedData.js';

const db = await openDatabase();
const result = await seedDatabase(db);
console.log('Seed result:', result);
await db.close();
