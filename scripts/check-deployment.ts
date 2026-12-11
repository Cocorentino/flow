import { loadEnv } from 'vite';
import { validateDeploymentConfig } from './deployment-config.ts';

try {
  validateDeploymentConfig(loadEnv('production', process.cwd(), 'VITE_'), { requireCloud: true });
  console.log(
    'Configuration publique vérifiée. Les essais de connexion et de synchronisation réels restent nécessaires.',
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Configuration de déploiement invalide.');
  process.exitCode = 1;
}
