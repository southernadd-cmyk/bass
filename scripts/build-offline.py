#!/usr/bin/env python3
"""Build the offline package after the normal site has passed its checks.
The original CD and ScummVM theme archives remain byte-identical at their
existing URLs; bounded offline piece/alias URLs contain exactly those bytes.
The manifest selects only the aliases and pieces, not duplicate originals.
"""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / '_site'
GAME = SITE / 'data' / 'games' / 'sky-cd'
LOCK = json.loads((ROOT / 'assets.lock.json').read_text())['game']['files']
PIECE = 5242880

def digest(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

for name,spec in LOCK.items():
    p=GAME/name
    if p.stat().st_size != spec['size'] or digest(p) != spec['sha256']:
        raise RuntimeError('Original CD hash mismatch: '+name)

# Copy exact slices of the user-provided, original hash-pinned game only.
pieces = []
with (GAME/'sky.dsk').open('rb') as f:
    for i in range((LOCK['sky.dsk']['size'] + PIECE - 1)//PIECE):
        p=GAME/f'offline-piece-{i:02}.bin'
        p.write_bytes(f.read(PIECE)); pieces.append(p)
    assert not f.read(1)
hash_all = hashlib.sha256()
for p in pieces:
    with p.open('rb') as f:
        hash_all.update(f.read())
assert hash_all.hexdigest() == LOCK['sky.dsk']['sha256']

for name in ['scummclassic','scummmodern']:
    a=SITE/'data'/f'{name}.zip'; b=SITE/'data'/f'{name}.bin'
    shutil.copyfile(a,b)
    assert digest(a) == digest(b)

# Directory indexes remain their original runtime shape. The engine opens
# the legacy named resources; setup.js remaps only the explicit offline path.
skip = {'.nojekyll','offline-worker.js','offline-manifest.json','data/games/sky-cd/sky.dsk','data/scummclassic.zip','data/scummmodern.zip'}
paths = sorted(p.relative_to(SITE).as_posix() for p in SITE.rglob('*') if p.is_file() and p.relative_to(SITE).as_posix() not in skip)
subprocess.run(['node', str(ROOT/'tools/generate-offline-manifest.cjs'), str(SITE), 'bass', *paths], check=True)
manifest=json.loads((SITE/'offline-manifest.json').read_text())
assert {f['path'] for f in manifest['files']} == set(paths)
assert all(f['bytes'] <= 64*1024*1024 for f in manifest['files'])
assert manifest['totalBytes'] <= 256*1024*1024
assert sum(p.stat().st_size for p in pieces) == LOCK['sky.dsk']['size']
print('Verified original hash pins and bounded immutable range pieces; original online paths preserved.')
