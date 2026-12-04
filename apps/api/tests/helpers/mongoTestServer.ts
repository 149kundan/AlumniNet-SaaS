import { existsSync } from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';

const CANDIDATE_SYSTEM_BINARIES: Array<{ path: string; version: string }> = [
  ...(process.env.MONGOMS_SYSTEM_BINARY
    ? [{ path: process.env.MONGOMS_SYSTEM_BINARY, version: process.env.MONGOMS_VERSION ?? '8.2.2' }]
    : []),
  { path: 'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe', version: '8.2.2' },
  { path: 'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe', version: '8.0.0' },
  { path: 'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe', version: '7.0.24' },
];

export async function createTestMongoServer(): Promise<MongoMemoryServer> {
  const match = CANDIDATE_SYSTEM_BINARIES.find((entry) => existsSync(entry.path));
  if (match) {
    return MongoMemoryServer.create({
      binary: {
        systemBinary: match.path,
        version: match.version,
      },
      instance: {
        storageEngine: 'wiredTiger',
        launchTimeout: 30000,
      },
    });
  }

  return MongoMemoryServer.create({
    instance: {
      launchTimeout: 30000,
    },
  });
}
