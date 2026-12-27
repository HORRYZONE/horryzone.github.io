"""Pack a folder of turntable PNGs into one file for the hall: python3 pack-spin.py <folder> <out.bin>"""
import io, struct, sys
from pathlib import Path
from PIL import Image

frames = []
for f in sorted(Path(sys.argv[1]).glob('*.png')):
    b = io.BytesIO()
    Image.open(f).convert('RGBA').save(b, 'WEBP', quality=72, alpha_quality=60, method=5)
    frames.append(b.getvalue())
assert frames, 'no PNG files found'
Path(sys.argv[2]).write_bytes(struct.pack(f'<{len(frames) + 1}I', len(frames), *map(len, frames)) + b''.join(frames))
print(len(frames), 'frames')
