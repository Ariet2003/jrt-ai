import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const globalForPrisma = global as unknown as { 
  prisma?: PrismaClient;
  prismaPool?: Pool;
};

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  
  if (!connectionString) {
    console.error('❌ DATABASE_URL is not set!');
    console.error('Available env vars:', Object.keys(process.env).filter(k => k.includes('DATA')));
    throw new Error('DATABASE_URL environment variable is not set. Please check your .env.local file.');
  }
  
  console.log('✅ Creating Prisma client with connection string');
  
  // Закрываем старый pool если существует
  if (globalForPrisma.prismaPool) {
    globalForPrisma.prismaPool.end().catch(console.error);
  }
  
  const pool = new Pool({ connectionString });
  globalForPrisma.prismaPool = pool;
  
  const adapter = new PrismaPg(pool);
  
  return new PrismaClient({ 
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

export const prisma = globalForPrisma.prisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
