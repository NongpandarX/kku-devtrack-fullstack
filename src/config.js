import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const config = {
  port: Number(process.env.PORT || 3000),
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'devtrack.sqlite'),
  jwtSecret: process.env.JWT_SECRET || 'kku-devtrack-local-dev-secret-change-in-prod',
  jwtExpiresInSeconds: Number(process.env.JWT_EXPIRES_IN || 60 * 60 * 24),
  publicDir: path.join(__dirname, '..', 'public'),
};
