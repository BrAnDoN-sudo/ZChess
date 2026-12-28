import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const targetDir = path.join(projectRoot, 'electron', 'bin', 'stockfish');
const targetExe = path.join(targetDir, 'stockfish.exe');
const force = process.argv.includes('--force');

const RELEASE_API = 'https://api.github.com/repos/official-stockfish/Stockfish/releases/latest';
const PREFERRED_PATTERNS = [
  /stockfish-windows-x86-64-avx2\.zip$/i,
  /stockfish-windows-x86-64-universal\.zip$/i,
  /stockfish-windows-x86-64-sse41-popcnt\.zip$/i,
  /stockfish-windows-x86-64\.zip$/i,
];

function verifyStockfish(exePath) {
  return new Promise((resolve) => {
    if (!fs.existsSync(exePath)) {
      resolve({ ok: false, reason: 'File does not exist' });
      return;
    }

    let output = '';
    let settled = false;
    const finish = (ok, reason = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill();
      } catch {
        // ignore
      }
      resolve({ ok, reason, output });
    };

    let child;
    try {
      child = spawn(exePath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      resolve({ ok: false, reason: String(err) });
      return;
    }

    const timer = setTimeout(() => finish(false, 'Timed out waiting for uciok'), 8000);

    child.on('error', (err) => finish(false, String(err)));
    child.on('exit', (code) => {
      if (!settled) {
        if (output.includes('uciok')) {
          finish(true);
        } else {
          finish(false, `Exited early with code ${code}`);
        }
      }
    });

    child.stdout.on('data', (chunk) => {
      output += chunk.toString('utf8');
      if (output.includes('uciok')) {
        finish(true);
      }
    });

    try {
      child.stdin.write('uci\nquit\n');
    } catch (err) {
      finish(false, String(err));
    }
  });
}

function findExeRecursive(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe') && entry.name.toLowerCase().includes('stockfish')) {
      return full;
    }
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findExeRecursive(full);
      if (found) return found;
    }
  }
  return null;
}

async function downloadFile(url, destination) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ZChess-Installer' },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status} ${res.statusText}) for ${url}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  await fsp.writeFile(destination, buffer);
}

async function main() {
  await fsp.mkdir(targetDir, { recursive: true });

  if (!force && fs.existsSync(targetExe)) {
    const check = await verifyStockfish(targetExe);
    if (check.ok) {
      const nameMatch = check.output.match(/^id name (.+)$/m);
      console.log(`Stockfish already present and verified: ${nameMatch ? nameMatch[1].trim() : targetExe}`);
      return;
    }
    console.warn(`Existing Stockfish failed verification (${check.reason}). Re-downloading...`);
  }

  console.log('Querying official Stockfish latest release on GitHub...');
  const releaseRes = await fetch(RELEASE_API, {
    headers: {
      'User-Agent': 'ZChess-Installer',
      Accept: 'application/vnd.github+json',
    },
  });
  if (!releaseRes.ok) {
    throw new Error(`Failed to fetch Stockfish releases (${releaseRes.status} ${releaseRes.statusText})`);
  }

  const release = await releaseRes.json();
  const assets = Array.isArray(release.assets) ? release.assets : [];

  const candidates = [];
  for (const pattern of PREFERRED_PATTERNS) {
    const match = assets.find((a) => typeof a.name === 'string' && pattern.test(a.name));
    if (match && !candidates.some((c) => c.name === match.name)) {
      candidates.push(match);
    }
  }
  // Fallback: any windows x86-64 zip
  for (const asset of assets) {
    if (
      typeof asset.name === 'string' &&
      /stockfish-windows-x86-64.*\.zip$/i.test(asset.name) &&
      !candidates.some((c) => c.name === asset.name)
    ) {
      candidates.push(asset);
    }
  }

  if (candidates.length === 0) {
    throw new Error('No Windows x86-64 Stockfish archive found in the latest release.');
  }

  const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'z-chess-stockfish-'));
  try {
    for (const candidate of candidates) {
      console.log(`Trying ${candidate.name} (${Math.round((candidate.size ?? 0) / 1024 / 1024)} MB)...`);
      const zipPath = path.join(tempRoot, candidate.name);
      const extractDir = path.join(tempRoot, candidate.name.replace(/\.zip$/i, ''));

      await downloadFile(candidate.browser_download_url, zipPath);
      await fsp.mkdir(extractDir, { recursive: true });

      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
        ],
        { stdio: 'inherit' }
      );

      const foundExe = findExeRecursive(extractDir);
      if (!foundExe) {
        console.warn(`No Stockfish .exe found inside ${candidate.name}, trying next candidate.`);
        continue;
      }

      const check = await verifyStockfish(foundExe);
      if (!check.ok) {
        console.warn(`${candidate.name} did not pass UCI check (${check.reason}), trying next candidate.`);
        continue;
      }

      await fsp.copyFile(foundExe, targetExe);
      const finalCheck = await verifyStockfish(targetExe);
      if (!finalCheck.ok) {
        throw new Error(`Copied binary failed UCI verification: ${finalCheck.reason}`);
      }

      const nameMatch = finalCheck.output.match(/^id name (.+)$/m);
      console.log(`SUCCESS: Bundled ${nameMatch ? nameMatch[1].trim() : candidate.name} -> ${targetExe}`);
      return;
    }

    throw new Error('All Stockfish Windows candidates failed verification on this CPU.');
  } finally {
    await fsp.rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('Failed to setup Stockfish:', err instanceof Error ? err.message : err);
  process.exit(1);
});
