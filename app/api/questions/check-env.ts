// Утилита для проверки переменных окружения
export function checkDatabaseUrl(): { ok: boolean; message: string } {
  const dbUrl = process.env.DATABASE_URL;
  
  if (!dbUrl) {
    console.error('❌ DATABASE_URL not found');
    console.error('Environment:', process.env.NODE_ENV);
    console.error('CWD:', process.cwd());
    return {
      ok: false,
      message: 'DATABASE_URL is not set. Please check .env.local file and restart the server.'
    };
  }
  
  console.log('✅ DATABASE_URL is set');
  return { ok: true, message: 'OK' };
}
