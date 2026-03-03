import * as fs from 'fs/promises';
import * as path from 'path';

export interface DesignVersion {
  version: number;
  timestamp: string;
  generatedBy: 'ai' | 'template';
  artifactPaths: string[];
  params?: Record<string, unknown>;
}

export interface DesignHistory {
  designId: string;
  versions: DesignVersion[];
  currentVersion: number;
}

function designDir(workspacePath: string, designId: string): string {
  return path.join(workspacePath, '.numex', 'designs', designId);
}

function versionDir(workspacePath: string, designId: string, version: number): string {
  return path.join(designDir(workspacePath, designId), `v${version}`);
}

function historyFile(workspacePath: string, designId: string): string {
  return path.join(designDir(workspacePath, designId), 'versions.json');
}

async function readHistory(workspacePath: string, designId: string): Promise<DesignHistory> {
  const filePath = historyFile(workspacePath, designId);
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as DesignHistory;
  } catch {
    return { designId, versions: [], currentVersion: 0 };
  }
}

async function writeHistory(
  workspacePath: string,
  designId: string,
  history: DesignHistory
): Promise<void> {
  const dir = designDir(workspacePath, designId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(historyFile(workspacePath, designId), JSON.stringify(history, null, 2), 'utf-8');
}

export async function saveVersion(
  workspacePath: string,
  designId: string,
  artifacts: Map<string, string | Buffer>,
  params?: Record<string, unknown>,
  generatedBy: 'ai' | 'template' = 'template'
): Promise<DesignVersion> {
  const history = await readHistory(workspacePath, designId);
  const nextVersion = history.currentVersion + 1;
  const vDir = versionDir(workspacePath, designId, nextVersion);
  await fs.mkdir(vDir, { recursive: true });

  const artifactPaths: string[] = [];
  const entries = Array.from(artifacts.entries());
  for (const [name, content] of entries) {
    const filePath = path.join(vDir, name);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    if (Buffer.isBuffer(content)) {
      await fs.writeFile(filePath, content);
    } else {
      await fs.writeFile(filePath, content, 'utf-8');
    }
    artifactPaths.push(name);
  }

  const rootDir = designDir(workspacePath, designId);
  for (const [name, content] of entries) {
    const filePath = path.join(rootDir, name);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    if (Buffer.isBuffer(content)) {
      await fs.writeFile(filePath, content);
    } else {
      await fs.writeFile(filePath, content, 'utf-8');
    }
  }

  const version: DesignVersion = {
    version: nextVersion,
    timestamp: new Date().toISOString(),
    generatedBy,
    artifactPaths,
    ...(params ? { params } : {}),
  };

  history.versions.push(version);
  history.currentVersion = nextVersion;
  await writeHistory(workspacePath, designId, history);

  return version;
}

export async function getHistory(
  workspacePath: string,
  designId: string
): Promise<DesignHistory> {
  return readHistory(workspacePath, designId);
}

export async function revertToVersion(
  workspacePath: string,
  designId: string,
  version: number
): Promise<DesignVersion> {
  const history = await readHistory(workspacePath, designId);
  const entry = history.versions.find((v) => v.version === version);
  if (!entry) {
    throw new Error(`Version ${version} does not exist for design "${designId}"`);
  }

  const vDir = versionDir(workspacePath, designId, version);
  const rootDir = designDir(workspacePath, designId);

  for (const artifactName of entry.artifactPaths) {
    const src = path.join(vDir, artifactName);
    const dest = path.join(rootDir, artifactName);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(src, dest);
  }

  return entry;
}

export async function getVersionArtifact(
  workspacePath: string,
  designId: string,
  version: number,
  artifactName: string
): Promise<string> {
  const filePath = path.join(versionDir(workspacePath, designId, version), artifactName);
  return fs.readFile(filePath, 'utf-8');
}
