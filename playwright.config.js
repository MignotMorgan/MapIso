import { defineConfig, devices } from '@playwright/test';

/**
 * Les tests dans de vrais navigateurs (npm run test:browser) : la démo s'ouvre, la carte se dessine,
 * et elle répond à la souris. WebKit est le moteur de Safari.
 * La démo est faite pour un grand écran (sa fenêtre mesure 1760 × 960) : pas de téléphone ici.
 */
const address = 'http://127.0.0.1:5503';
const onGitHub = !!process.env.CI;
const screen = { viewport: { width: 1850, height: 1050 } };

export default defineConfig({
    testDir: 'tests/browser',
    forbidOnly: onGitHub,
    reporter: onGitHub ? [['list'], ['github']] : 'list',
    // Quand un test échoue, son enregistrement est gardé dans test-results/.
    use: { baseURL: address, trace: 'retain-on-failure' },
    webServer: { command: 'node tests/browser/server.js', url: address + '/MapIso/index.html', reuseExistingServer: !onGitHub },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'], ...screen } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'], ...screen } },
        { name: 'webkit', use: { ...devices['Desktop Safari'], ...screen } }
    ]
});
