import { execFileSync } from 'child_process';
import { statSync } from 'fs';
import { join } from 'path';

const repoRoot = join(__dirname, '..', '..');

describe('packaged click sound', () => {
  it('is large enough for generateSound to reuse it instead of calling ElevenLabs', () => {
    // sounds.ts MIN_VALID_FILE_SIZE = 1000
    expect(statSync(join(repoRoot, 'assets', 'sounds', 'click.mp3')).size).toBeGreaterThanOrEqual(1000);
  });

  it('ships in the npm package while the ElevenLabs-generated sounds do not', () => {
    const [pack] = JSON.parse(
      execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: repoRoot, encoding: 'utf8' })
    );
    const soundFiles = pack.files.map((f: { path: string }) => f.path).filter((p: string) => p.startsWith('assets/'));
    expect(soundFiles).toEqual(['assets/sounds/click.mp3']);
  });
});
